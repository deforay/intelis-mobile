import type { Icon } from 'phosphor-react-native';

export type IconName =
  | 'edit' | 'results' | 'report'
  | 'back' | 'sync' | 'backspace' | 'calendar' | 'down' | 'forward' | 'previous' | 'up' | 'check' | 'done'
  | 'ticked' | 'notTicked' | 'chosen' | 'notChosen' | 'show' | 'hide' | 'list' | 'add'
  | 'signOut' | 'viralLoad' | 'infant' | 'discard' | 'send' | 'warning' | 'search' | 'close';

export const shapes: Record<IconName, Icon>;
