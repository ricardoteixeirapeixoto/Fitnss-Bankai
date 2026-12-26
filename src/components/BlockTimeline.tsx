import React from 'react';
import { ZONE_META } from '../data/presets';
import { WorkoutBlock } from '../types';

interface BlockTimelineProps {
  blocks: WorkoutBlock[];
  activeIndex?: number;
  activeProgress?: number; // 0..1
  height?: number;
  interactive?: boolean;
  onSelectBlock?: (index: number) => void;
}

export const BlockTimeline: React.FC<BlockTimelineProps> = ({
  blocks,
  activeIndex,
  activeProgress = 0,
  height = 10,
  interactive = false,
  onSelectBlock,
}) => {
  const total = Math.max(1, blocks.reduce((acc, b) => acc + b.durationSec, 0));

  return (
    <div className="flex w-full items-center gap-[3px]" style={{ height }}>
      {blocks.map((block, idx) => {
        const meta = ZONE_META[block.zone];
        const widthPct = (block.durationSec / total) * 100;
        const isPast = activeIndex !== undefined && idx < activeIndex;
        const isCurrent = activeIndex !== undefined && idx === activeIndex;
        const isPreview = activeIndex === undefined;
        const barHeight = isPreview ? `${34 + meta.intensity * 13}%` : '100%';

        if (!interactive) {
          return (
            <div
              key={block.id}
              title={`${block.label} • ${block.speedKmh} km/h • ${block.inclinePct}%`}
              className="relative overflow-hidden rounded-full"
              style={{
                width: `${widthPct}%`,
                height: barHeight,
                backgroundColor: isPast ? meta.color : isPreview ? meta.color : 'rgba(255,255,255,0.12)',
                opacity: isPast ? 0.52 : isPreview ? 0.88 : 1,
                boxShadow: isCurrent ? `0 0 12px ${meta.glow}` : undefined,
                alignSelf: isPreview ? 'flex-end' : 'stretch',
              }}
            >
              {isCurrent && (
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${Math.min(100, Math.max(4, activeProgress * 100))}%`,
                    backgroundColor: meta.color,
                    boxShadow: `0 0 10px ${meta.glow}`,
                  }}
                />
              )}
            </div>
          );
        }

        return (
          <button
            key={block.id}
            type="button"
            onClick={() => onSelectBlock?.(idx)}
            title={`${block.label} • ${block.speedKmh} km/h • ${block.inclinePct}%`}
            className="relative overflow-hidden rounded-full transition-all cursor-pointer hover:brightness-125"
            style={{
              width: `${widthPct}%`,
              height: barHeight,
              backgroundColor: isPast ? meta.color : isPreview ? meta.color : 'rgba(255,255,255,0.12)',
              opacity: isPast ? 0.52 : isPreview ? 0.88 : 1,
              boxShadow: isCurrent ? `0 0 12px ${meta.glow}` : undefined,
              alignSelf: isPreview ? 'flex-end' : 'stretch',
            }}
          >
            {isCurrent && (
              <div
                className="h-full rounded-full transition-[width] duration-150"
                style={{
                  width: `${Math.min(100, Math.max(4, activeProgress * 100))}%`,
                  backgroundColor: meta.color,
                  boxShadow: `0 0 10px ${meta.glow}`,
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
