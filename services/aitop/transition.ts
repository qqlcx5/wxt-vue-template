import type { AitopWorkflow, AitopWorkflowTransition } from '@/types/aitop';

export interface TransitionOption {
  id: string;
  name: string;
  targetId: string;
  targetName: string;
  targetType?: string;
  /** 平台放行、且不需要在 AITOP 页面补表单或跑脚本，才能在看板里直接执行 */
  runnable: boolean;
  reason?: string;
}

export interface TransitionCheckResult {
  result?: boolean;
  message?: string;
}

/** checkTransition 接口的返回是「itemId$workflowId$transitionId」拼出来的 key */
export const checkKey = (itemId: string, workflowId: string, transitionId: string): string =>
  `${itemId}$${workflowId}$${transitionId}`;

/** 从当前状态出发的流转 */
export function transitionsFrom(workflow: AitopWorkflow, statusId?: string): AitopWorkflowTransition[] {
  if (!statusId) return [];
  return (workflow.transitions ?? []).filter((t) => t.source?.key === statusId);
}

export function toTransitionOptions(
  workflow: AitopWorkflow,
  statusId: string | undefined,
  checks: Record<string, TransitionCheckResult>,
  itemId: string,
): TransitionOption[] {
  const nodeById = new Map((workflow.nodes ?? []).map((n) => [n.statusId ?? n.id, n]));

  return transitionsFrom(workflow, statusId).map((t) => {
    const targetId = t.target?.key ?? '';
    const node = nodeById.get(targetId);
    const check = checks[checkKey(itemId, workflow.objectId, t.id)];
    const needsPage = !!t.parameters?.screen?.key || !!t.parameters?.scriptValidator;

    let runnable = false;
    let reason: string | undefined;
    if (!check) reason = '没拿到平台校验结果';
    else if (check.result !== true) reason = check.message ?? '平台不允许现在做这条流转';
    else if (needsPage) reason = '这条流转要补表单或跑脚本，得在 AITOP 页面里做';
    else runnable = true;

    return {
      id: t.id,
      name: t.name,
      targetId,
      targetName: node?.name ?? t.target?.name ?? targetId,
      targetType: node?.key,
      runnable,
      reason,
    };
  });
}
