// Method walkthrough based on the paper's overview, execution diagram and
// algorithm. Clip times are seconds in the author's 24 s teaching excerpt.
// The reuse route applies the same requirement to a populated skill library.
export const mainPath=['lead','analyze','plan','observe','execute','monitor','notebook'];
export const branch=['teach','learn'];
export const roles={
  lead:{name:['Lead agent','主 Agent'],short:['Lead','主 Agent'],function:['Assign','任务编排'],icon:'lead',clip:[20.4,23.72],crop:true},
  analyze:{name:['Analyzer','分析 Agent'],short:['Analyzer','任务分析'],function:['Review requirements','梳理需求'],icon:'analyze',clip:[1.65,3.55]},
  plan:{name:['Planner','规划 Agent'],short:['Planner','技能规划'],function:['Match skills','匹配技能'],icon:'plan',clip:[3.55,6.55]},
  teach:{name:['Human demonstration','人工示教'],short:['Human teaching','人工示教'],function:['Demonstrate','提供示范'],icon:'teach',clip:[6.8,12.96],crop:true},
  learn:{name:['Skill acquisition','离线学习与验证'],short:['Skill learning','学习与验证'],function:['Validate & register','验证并登记'],icon:'learn',clip:[13.36,19.74]},
  observe:{name:['Observer','观测 Agent'],short:['Observer','现场观测'],function:['Check readiness','确认初始状态'],icon:'observe',clip:[20.18,21.12],crop:true},
  execute:{name:['Executor','执行 Agent'],short:['Executor','任务执行'],function:['Run the skill','执行技能'],icon:'execute',clip:[20.15,23.73],crop:true},
  monitor:{name:['Monitor','监控 Agent'],short:['Monitor','结果核验'],function:['Verify outcome','核对结果'],icon:'monitor',clip:[22.04,23.72],crop:true},
  notebook:{name:['Experiment notebook','实验笔记'],short:['Notebook','实验笔记'],function:['Record & reuse','记录与复用'],icon:'notebook',clip:[15.4,19.5]}
};
export function makeCase(reuse=false){
  const route=[...mainPath];
  if(!reuse)route.splice(3,0,...branch);
  const work={
    lead:{
      title:reuse?['What can the next task reuse?','下一次任务能沿用什么？']:['Who takes the first assignment?','主 Agent 先把任务交给谁？'],
      detail:reuse?['The lead gives the analyzer the new request and the previous task record.','主 Agent 把新需求和上一轮的实验笔记一起交给分析 Agent。']:['The lead asks the analyzer to define a successful outcome. The planner will use that definition to search the skill library.','主 Agent 先请分析 Agent 明确完成标准，再请规划 Agent 据此查找技能。监控 Agent 最后会用同一份标准核验结果。'],
      result:reuse?['New request + prior notebook entry','本次需求与上一轮记录']:['Task brief · Reagent aspiration','任务单 · 试剂吸取'],
      facts:reuse?[[['Prior outcome','上轮结果'],['Verified','已核验']],[['Library','技能库'],['Skill registered','技能已登记']]]:[[['Task','任务'],['Reagent aspiration','试剂吸取']],[['Deliverable','目标'],['Independent execution','机器人独立完成']]]
    },
    analyze:{
      title:['What counts as success?','怎样才算完成了任务？'],
      detail:['The analyzer separates the requested behavior, the object it refers to and the expected outcome. A human reviews the requirement before planning.','分析 Agent 把任务拆成行为、对象和预期结果。研究人员确认这项需求后，规划 Agent 就有了明确的匹配依据。'],
      result:['Reviewed requirement','已确认的需求单'],
      facts:[[['Behavior','所需行为'],['Reagent aspiration','试剂吸取']],[['Review','需求确认'],['Reviewed by the operator','研究人员已确认']]]
    },
    plan:reuse?{
      title:['Which skill already fits?','这次能直接复用哪项技能？'],
      detail:['The planner finds the entry from the previous round. Its object and validation scope match this request, so the observer can check the current scene.','规划 Agent 找到了上轮登记的技能。它对照操作对象和验证范围，确认匹配后，把任务直接交给观测 Agent。'],
      result:['Matched skill + observation request','匹配结果与观测请求'],
      facts:[[['Library match','匹配来源'],['Previous registration','上轮登记的技能']],[['Next','下一站'],['Scene observation','现场观测']]],clip:[17.05,19.72]
    }:{
      title:['Which part needs teaching?','哪一项能力需要人来教？'],
      detail:['The planner keeps the skills that match. It links the remaining gap to this step and asks the operator for a targeted demonstration.','规划 Agent 保留已匹配的部分，找到本次任务中的技能缺口。它标记需要示教的步骤，学习完成后就从这里继续。'],
      result:['Teaching request · Reagent aspiration','示教请求 · 试剂吸取'],
      facts:[[['Matched steps','已匹配步骤'],['Keep in the plan','保留原安排']],[['Gap','待学习技能'],['Reagent aspiration','试剂吸取']]]
    },
    teach:{
      title:['What does the operator contribute?','人的示范如何接回原任务？'],
      detail:['The operator demonstrates the requested behavior. The team associates the observations and actions with the request that triggered the demonstration.','研究人员针对缺口完成示范。系统把示范中的观测和动作关联到原来的示教请求，让学习环节知道这段经验解决了哪个问题。'],
      result:['Demonstration linked to the request','关联原需求的示范记录'],
      facts:[[['Contributor','示范者'],['Human operator','研究人员']],[['Evidence','记录内容'],['Observations + actions','观测与动作']]]
    },
    learn:{
      title:['When does the skill enter the library?','示范怎样成为可复用的技能？'],
      detail:['Accepted demonstrations feed an offline update. Execution validation determines which version enters the library. The lead returns to the step that requested it.','审核通过的示范用于离线更新。候选技能经过执行验证后登记入库，主 Agent 再回到发起示教请求的步骤。'],
      result:['Validated skill entry','已验证的技能条目'],
      facts:[[['Update','更新方式'],['Offline learning','离线学习']],[['Library','技能库变化'],['New skill registered','新增已验证技能']]]
    },
    observe:{
      title:['Is the scene ready?','现场状态符合要求吗？'],
      detail:['The observer compares the current scene with the skill’s entry conditions. It passes the observed state to the executor and keeps a reference for the final check.','观测 Agent 把当前画面与技能所需的起始状态作对照，向执行 Agent 传递就绪结果，同时留下可供后续核验的执行前记录。'],
      result:['Readiness result + initial state','就绪判断与执行前状态'],
      facts:[[['Input','观测来源'],['Current scene','现场画面']],[['Readiness','检查结果'],['Ready for execution','已就绪']]]
    },
    execute:{
      title:['How does the plan become an action?','计划怎样变成机器人动作？'],
      detail:['The executor hands the matched skill to the runtime. As the robot acts, the runtime reports progress. A completion event prompts the monitor to examine the outcome.','执行 Agent 调用已匹配的技能，跟踪机器人的动作进度。动作结束后，它把执行记录交给监控 Agent 核验。'],
      result:['Progress events + end-of-action signal','进展事件与动作结束信号'],
      facts:[[['Skill source','技能来源'],reuse?['Previous entry','上轮登记']:['Newly validated','本轮验证']],[['Execution','执行主体'],['Robot','机器人']]]
    },
    monitor:{
      title:['Did the outcome meet the goal?','动作结束后，结果符合目标吗？'],
      detail:['The monitor compares the observed outcome with the reviewed requirement. It returns a verdict with supporting evidence so the lead can advance the task.','监控 Agent 取回最初确认的需求，把预期结果与执行后的画面和状态作对照。它把判断连同依据交给主 Agent。'],
      result:['Verified outcome + evidence','核验结论与结果证据'],
      facts:[[['Reference','对照依据'],['Reviewed requirement','原始需求单']],[['Outcome','核验结果'],['Goal met','符合预期']]]
    },
    notebook:{
      title:reuse?['What carried over from the first run?','第二次任务省去了哪些环节？']:['What will the next task inherit?','下一次任务能从哪里接着做？'],
      detail:reuse?['The second plan went straight from matching to observation. The notebook connects the reused skill to this task’s own evidence and result.','本次规划从技能匹配直接进入了现场观测。实验笔记把复用的技能与这一次的观测和结果关联起来。']:['The lead records the original requirement, skill version, before-and-after states and verification. Try the same request again with the updated library.','主 Agent 在实验笔记中把需求、技能版本、执行前后状态和核验结果串在一起。带着更新后的技能库再走一遍，看看规划 Agent 会怎样选择。'],
      result:reuse?['Completed run · Skill reused','本轮完成 · 已复用技能']:['Notebook entry + reusable skill','实验记录与可复用技能'],
      facts:[[['Skill','技能状态'],reuse?['Reused','已复用']:['Registered','已登记']],[['Evidence','证据来源'],['This task’s verification','本次任务的核验结果']]]
    }
  };
  return route.map((id,index)=>({
    id,...roles[id],...work[id],from:route[index-1],next:route[index+1],
    received:index?work[route[index-1]].result:(reuse?['Same requirement, updated library','相同需求与更新后的技能库']:['Have the robot perform reagent aspiration independently.','让机器人独立完成试剂吸取。'])
  }));
}
