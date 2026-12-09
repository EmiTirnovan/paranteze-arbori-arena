import React, { useMemo } from 'react';
import { layoutTree, parseTree } from '../lib/tree';

interface TreeSvgProps {
  expr: string;
  highlightNodes?: string[];
  dark?: boolean;
  compact?: boolean;
}

export const TreeSvg: React.FC<TreeSvgProps> = ({
  expr,
  highlightNodes = [],
  dark = false,
  compact = false,
}) => {
  const layout = useMemo(() => {
    const { tree } = parseTree(expr);
    return layoutTree(tree);
  }, [expr]);

  const highlightSet = useMemo(() => new Set(highlightNodes), [highlightNodes]);
  const nodeR = compact ? 18 : 22;

  return (
    <div className={`tree-svg-wrap ${dark ? 'tree-svg-dark' : ''}`}>
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="tree-svg"
        role="img"
        aria-label={`Arbore binar ${expr}`}
      >
        {/* Edges first (behind circles) */}
        {layout.edges.map((e) => {
          const toNode = layout.nodes.find((n) => n.id === e.toId);
          const isHighlight = toNode ? highlightSet.has(toNode.val) : false;
          return (
            <line
              key={`${e.fromId}-${e.toId}`}
              x1={e.x1}
              y1={e.y1}
              x2={e.x2}
              y2={e.y2}
              stroke={isHighlight ? '#EA580C' : dark ? '#64748B' : '#94A3B8'}
              strokeWidth={isHighlight ? 3.5 : 2.6}
              strokeLinecap="round"
            />
          );
        })}

        {/* Nodes */}
        {layout.nodes.map((n) => {
          const isHighlight = highlightSet.has(n.val);
          let fill = dark ? '#1E293B' : '#FFFFFF';
          let stroke = dark ? '#5EEAD4' : '#0F766E';
          let textColor = dark ? '#F8FAFC' : '#0F172A';

          if (n.isRoot && !isHighlight) {
            fill = dark ? '#14B8A6' : '#0F766E';
            stroke = dark ? '#5EEAD4' : '#115E59';
            textColor = dark ? '#0F172A' : '#FFFFFF';
          }
          if (isHighlight) {
            fill = '#EA580C';
            stroke = '#FDBA74';
            textColor = '#FFFFFF';
          }

          return (
            <g key={n.id} className={isHighlight ? 'tree-node-pulse' : ''}>
              {isHighlight && (
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={nodeR + 6}
                  fill="none"
                  stroke="#EA580C"
                  strokeWidth={2}
                  strokeOpacity={0.45}
                />
              )}
              <circle
                cx={n.x}
                cy={n.y}
                r={nodeR}
                fill={fill}
                stroke={stroke}
                strokeWidth={isHighlight ? 3 : 2.5}
              />
              <text
                x={n.x}
                y={n.y + 1}
                textAnchor="middle"
                dominantBaseline="central"
                fill={textColor}
                fontFamily="'JetBrains Mono', monospace"
                fontWeight={800}
                fontSize={n.val.length > 2 ? 13 : compact ? 14 : 16}
              >
                {n.val}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
