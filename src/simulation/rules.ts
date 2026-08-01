import { readRuntimePath } from '@/simulation/state';
import type {
  RequirementDefinition,
  RequirementEvidence,
  RuleExpression,
  RuleLiteral,
  RuntimeState,
} from '@/simulation/types';

function unsupportedOperator(expression: never): never {
  const operator = (expression as { readonly kind?: string }).kind ?? 'unknown';
  throw new Error(`Unsupported rule operator "${operator}".`);
}

function asRuleLiteral(value: unknown, expression: RuleExpression): RuleLiteral {
  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'string'
  ) {
    return value;
  }

  throw new Error(`Rule expression "${expression.kind}" did not resolve to a scalar value.`);
}

function asBoolean(value: RuleLiteral, expression: RuleExpression): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Rule expression "${expression.kind}" must resolve to a boolean.`);
  }

  return value;
}

function asNumber(value: RuleLiteral, expression: RuleExpression): number {
  if (typeof value !== 'number') {
    throw new Error(`Rule expression "${expression.kind}" requires numeric operands.`);
  }

  return value;
}

export function evaluateRule(expression: RuleExpression, state: RuntimeState): RuleLiteral {
  switch (expression.kind) {
    case 'literal':
      return expression.value;
    case 'path':
      return asRuleLiteral(readRuntimePath(state, expression.path), expression);
    case 'not':
      return !asBoolean(evaluateRule(expression.operand, state), expression.operand);
    case 'all':
      return expression.operands.every((operand) =>
        asBoolean(evaluateRule(operand, state), operand),
      );
    case 'any':
      return expression.operands.some((operand) =>
        asBoolean(evaluateRule(operand, state), operand),
      );
    case 'equals':
      return evaluateRule(expression.left, state) === evaluateRule(expression.right, state);
    case 'not-equals':
      return evaluateRule(expression.left, state) !== evaluateRule(expression.right, state);
    case 'greater-than':
      return (
        asNumber(evaluateRule(expression.left, state), expression.left) >
        asNumber(evaluateRule(expression.right, state), expression.right)
      );
    case 'greater-than-or-equal':
      return (
        asNumber(evaluateRule(expression.left, state), expression.left) >=
        asNumber(evaluateRule(expression.right, state), expression.right)
      );
    case 'less-than':
      return (
        asNumber(evaluateRule(expression.left, state), expression.left) <
        asNumber(evaluateRule(expression.right, state), expression.right)
      );
    case 'less-than-or-equal':
      return (
        asNumber(evaluateRule(expression.left, state), expression.left) <=
        asNumber(evaluateRule(expression.right, state), expression.right)
      );
    default:
      return unsupportedOperator(expression);
  }
}

export function evaluateBooleanRule(expression: RuleExpression, state: RuntimeState): boolean {
  return asBoolean(evaluateRule(expression, state), expression);
}

export function evaluateRequirements(
  definitions: readonly RequirementDefinition[] | undefined,
  ids: readonly string[] | undefined,
  state: RuntimeState,
): readonly RequirementEvidence[] {
  const byId = new Map((definitions ?? []).map((definition) => [definition.id, definition]));

  return [...(ids ?? [])]
    .sort((left, right) => left.localeCompare(right))
    .map((id) => {
      const definition = byId.get(id);
      if (definition === undefined) {
        throw new Error(`Requirement "${id}" is not defined.`);
      }

      const evaluated = evaluateBooleanRule(definition.expression, state);
      return {
        id: definition.id,
        kind: definition.kind,
        passed: definition.kind === 'permissive' ? evaluated : !evaluated,
        message: definition.message,
      };
    });
}
