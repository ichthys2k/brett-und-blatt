/** 3D-Würfeltisch (#811). Standardexport für `React.lazy`; Leichtes ohne three.js unter `@brett-und-blatt/dice3d/light`. */
export {
  default,
  type DiceTableProps,
  type DiceTableSimDie,
  type DiceTableSimRequest,
  type DiceTableSimTrajectory,
  type DiceTableSimulator,
  type TableDie,
} from './DiceTable';
export * from './light';
export type { DieFaces } from './shapes';
