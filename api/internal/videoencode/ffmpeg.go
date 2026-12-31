package videoencode

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

const (
	// encodeTimeout stops a video that would keep the CPU busy forever.
	encodeTimeout = 6 * time.Hour
	// keyframeSeconds is the gap between frames that playback can start from.
	// After skipping ahead, a player first loads everything since the last one.
	keyframeSeconds = 2
)

// inputArgs come before every input. Uploads can't be trusted: without the
// lists, a playlist named .mp4 could make ffmpeg read other files on the
// server or open network connections.
var inputArgs = []string{
	"-protocol_whitelist", "file",
	"-format_whitelist", "mov,matroska,webm,avi,ogg,mpeg,mpegts,flv,asf",
}

type videoInfo struct {
	codec, pixFmt, transfer string
	width, height           int
	// seconds and bitrate are 0 when the file doesn't tell.
	seconds float64
	bitrate int64
}

// playsEverywhere reports whether browsers in general can play the original.
// Phones often record HEVC, which many can't.
func (v videoInfo) playsEverywhere() bool {
	switch v.codec {
	case "h264":
		return v.pixFmt == "yuv420p" || v.pixFmt == "yuvj420p"
	case "vp8", "vp9", "av1":
		return !v.hdr()
	}
	return false
}

func (v videoInfo) hdr() bool {
	return v.transfer == "smpte2084" || v.transfer == "arib-std-b67"
}

// smallEnough reports whether the original loads fast as it is.
func (v videoInfo) smallEnough(opts Options) bool {
	return v.playsEverywhere() && min(v.width, v.height) <= opts.MaxResolution &&
		v.bitrate > 0 && float64(v.bitrate) <= opts.MaxBitrate*1e6*0.9
}

func probe(ctx context.Context, path string) (videoInfo, error) {
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	args := append([]string{"-v", "error"}, inputArgs...)
	args = append(args, "-select_streams", "V:0",
		"-show_entries", "stream=codec_name,pix_fmt,color_transfer,width,height:format=duration,bit_rate",
		"-of", "json", "file:"+path)
	out, err := run(ctx, "ffprobe", args)
	if err != nil {
		return videoInfo{}, err
	}
	var res struct {
		Streams []struct {
			Codec    string `json:"codec_name"`
			PixFmt   string `json:"pix_fmt"`
			Transfer string `json:"color_transfer"`
			Width    int    `json:"width"`
			Height   int    `json:"height"`
		} `json:"streams"`
		Format struct {
			Duration string `json:"duration"`
			BitRate  string `json:"bit_rate"`
		} `json:"format"`
	}
	if err := json.Unmarshal(out, &res); err != nil {
		return videoInfo{}, err
	}
	if len(res.Streams) == 0 {
		return videoInfo{}, errNoVideo
	}
	st := res.Streams[0]
	info := videoInfo{codec: st.Codec, pixFmt: st.PixFmt, transfer: st.Transfer, width: st.Width, height: st.Height}
	info.seconds, _ = strconv.ParseFloat(res.Format.Duration, 64)
	info.bitrate, _ = strconv.ParseInt(res.Format.BitRate, 10, 64)
	return info, nil
}

var errNoVideo = errors.New("no video in the file")

// encode writes src to dst as an H.264 MP4 that every browser plays, with its
// index in front so that playback starts without reading the end first.
func encode(ctx context.Context, src, dst string, info videoInfo, opts Options) error {
	ctx, cancel := context.WithTimeout(ctx, encodeTimeout)
	defer cancel()

	// The dimensions here already have the phone's rotation applied.
	ratio := fmt.Sprintf(`min(1\,%d/min(iw\,ih))`, opts.MaxResolution)
	filter := fmt.Sprintf("scale=w=trunc(iw*%s/2)*2:h=trunc(ih*%s/2)*2", ratio, ratio)
	if info.hdr() {
		// Scaled first, as tone mapping works on large floating-point frames.
		filter += ",zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv"
	}
	filter += ",format=yuv420p"

	n := strconv.Itoa(opts.Threads)
	kbps := int(opts.MaxBitrate * 1000)
	args := []string{"-v", "error", "-nostdin", "-y", "-threads", n, "-filter_threads", n}
	args = append(args, inputArgs...)
	args = append(args, "-i", "file:"+src,
		"-map", "0:V:0", "-map", "0:a:0?",
		// Phones store where a video was taken; the copy doesn't need it.
		"-map_metadata", "-1", "-map_chapters", "-1",
		"-vf", filter, "-fpsmax", "60",
		"-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-threads", n,
		"-maxrate", fmt.Sprintf("%dk", kbps), "-bufsize", fmt.Sprintf("%dk", 2*kbps),
		"-force_key_frames", fmt.Sprintf("expr:gte(t,n_forced*%d)", keyframeSeconds),
		"-c:a", "aac", "-b:a", "128k", "-ac", "2",
		"-movflags", "+faststart", "-f", "mp4", "file:"+dst)
	name := "ffmpeg"
	// On a shared host everything else comes first.
	if _, err := exec.LookPath("nice"); err == nil {
		name, args = "nice", append([]string{"-n", "19", "ffmpeg"}, args...)
	}
	if _, err := run(ctx, name, args); err != nil {
		return err
	}

	// A damaged file can end early without an error.
	out, err := probe(ctx, dst)
	if err != nil {
		return err
	}
	if info.seconds > 0 && math.Abs(out.seconds-info.seconds) > max(2, info.seconds*0.05) {
		return fmt.Errorf("the copy is %.1fs long, the original %.1fs", out.seconds, info.seconds)
	}
	return nil
}

func run(ctx context.Context, name string, args []string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, name, args...)
	// ffmpeg needs none of our settings, which include secrets.
	cmd.Env = []string{"PATH=" + os.Getenv("PATH")}
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		msg := strings.TrimSpace(stderr.String())
		if len(msg) > 500 {
			msg = msg[len(msg)-500:]
		}
		return nil, fmt.Errorf("%s: %w: %s", name, err, msg)
	}
	return stdout.Bytes(), nil
}

// installed reports whether both programs can be run.
func installed() bool {
	for _, name := range []string{"ffmpeg", "ffprobe"} {
		if _, err := exec.LookPath(name); err != nil {
			return false
		}
	}
	return true
}
