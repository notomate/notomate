import React from 'react';
import { WhiteboardImageData } from '../../../../../types/view';
import { Viewport } from '../../tools/types';

interface ImageObjectProps {
    data: WhiteboardImageData;
    viewport: Viewport;
}

/** An uploaded picture, positioned in screen space like the other middle-layer objects. */
const ImageObject: React.FC<ImageObjectProps> = ({ data, viewport }) => {
    if (!data?.position || !data?.dimensions || !data.src) return null;
    const { x: panX, y: panY, zoom } = viewport;
    return (
        <img
            src={data.src}
            alt={data.name ?? ''}
            draggable={false}
            className="absolute select-none rounded-sm object-fill shadow-[0_4px_12px_rgba(0,0,0,0.12)]"
            style={{
                left: data.position.x * zoom + panX,
                top: data.position.y * zoom + panY,
                width: data.dimensions.width * zoom,
                height: data.dimensions.height * zoom,
            }}
        />
    );
};

export default ImageObject;
