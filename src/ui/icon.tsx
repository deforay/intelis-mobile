import { shapes, type IconName } from './icon-shapes';

export type { IconName };

export function Icon({ name, size, color, filled = false }: { name: IconName; size: number; color: string; filled?: boolean }) {
  const Shape = shapes[name];
  return <Shape size={size} color={color} weight={filled ? 'fill' : 'regular'} />;
}
