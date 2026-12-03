/* Mathe-Bausteine (#1127): exakte Brüche, Ausdrücke und Aufgabenvorlagen. */
export {
  type Rational,
  MathError,
  rat,
  add as ratAdd,
  sub as ratSub,
  mul as ratMul,
  div as ratDiv,
  neg as ratNeg,
  cmp as ratCmp,
  eq as ratEq,
  toNumber as ratToNumber,
  isTerminating,
  parseRational,
  formatRational,
  formatDecimal,
  checkTypedAnswer,
  fractionToTex,
  rationalToTex,
  writtenForm,
  NUMBER_FORMATS,
  type NumberFormat,
} from './rational';
export { parseExpr, evalExpr, evaluate, exprVariables, parseCondition, checkCondition, type Expr, type Scope, type Condition } from './expr';
export {
  compileTemplate,
  instantiate,
  instantiateMany,
  templateProblem,
  templateExample,
  nearbyAnswers,
  trapAnswers,
  type TrapAnswer,
  splitStatements,
  texifyFractions,
  type TaskTemplateSource,
  type CompiledTemplate,
  type TaskInstance,
} from './template';
export { ERROR_RULES, errorRuleLabel, parseErrorRules, type ErrorRuleInfo, type CompiledErrorRule } from './errors';
export { checkFigure, figureAlt, figureCode, figureFileName, figureFromFileName, figureMediaSvg, figureSvg, FIGURE_HELP, isMathFigure, parseFigure, type Figure } from './figures';
