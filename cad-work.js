import {budgetLabel, scheduleSteps} from './time-budget.js';

const cadApp = /(?<![a-z])(?:auto\s*cad|zwcad|gstarcad|cad)(?![a-z])|中望(?:CAD)?|浩辰(?:CAD)?/iu;
const drawingFile = /(?<![a-z])(?:dwg|dxf)(?![a-z])/iu;
const drawing = /cad\s*图(?:纸|档|样)?(?!层|元)|图纸|底图|制图|绘图|画图|平面(?:布置|布局|设计)图?|平面图|户型图|施工图|立面图|剖面图|详图|零件图|工程图|装配图|总图|接线图|管线图|布置图|布局图|尺寸标注/iu;
const creation = /绘制|绘出|绘一|出图|制图|画|绘图|设计|排布|布置|标注|建图|补齐|补全|补上|添加|标出|改图|修改|调整|制作|完成|生成|创建|输出|交付|导出|转换?成|转为|另存为?|帮我做|做一|做个|批量处理|draft|draw|create|design|generate|produce|convert/iu;
const localRestrictions = /(?:不要|不用|拒绝|禁用|禁止|不使用)\s*(?:再?用|使用)?\s*(?:codex|AI|智能体|代理)|(?:只(?:能|想)?用|指定|让|交给|必须(?:使用|用))\s*(?:workbuddy|claude(?:\s*code)?|cursor|copilot)|禁止联网|不得联网|必须断网|不能联网|(?:必须|只能|完全)离线|(?:资料|数据|文件)(?:不得|不能|不可)上(?:传|云)/iu;
const unavailableAgent = /(?:不能|不可|无法|不能够|不允许|不支持|没法|禁止|不得)\s*(?:使用|用|访问|调用|登录|接入|连接|运行|启用)\s*codex|codex\s*(?:不可用|用不了|无法访问|不能使用|被禁用)|(?:只(?:能|可|许|允许)?(?:使用|用|采用)?|仅(?:限|允许|使用|用)|必须(?:使用|用|采用))\s*(?:国产|国内)(?:的|厂商的?)?\s*(?:AI\s*)?(?:工具|智能体|代理|模型|Agent)/iu;
const education = /教(?:我|会)|带(?:我|着我)(?:学|练|一步)|想(?:学会|学|自己练)|学习(?:如何|怎么|CAD|绘图|制图)|练习(?:题|怎么|绘制)|陪练|教程|教学|操作步骤|命令(?:清单|速查)|给我讲|(?:如何|怎样|怎么)(?:在|用)?[^，。！？\n]{0,16}(?:画|绘|做|打|生成|标注|创建|设置|使用)|how (?:do i|to) /iu;
const nonDrawingRequest = /(?:解释|分析|解读|判断|讲解|说明|审查|审核|审阅|检查|核对|查看|统计|对比|比较|介绍|推荐)(?:一下)?[^，。！？\n]{0,30}(?:图|尺寸|文件|CAD|DWG|DXF)|(?:CAD|DWG|DXF).{0,20}(?:是什么|的区别|有什么|怎么选)|(?:写|生成|制作|起草|撰写|提供|给我)[^，。！？\n]{0,24}(?:教程|文案|讲义|文章|邮件|说明书|提示词|培训课件|操作指南|周报|演讲稿|教学视频)|(?:脚本|插件|程序|命令).{0,8}(?:源代码|源码)|(?:写|开发|编写|修复|调试|制作).{0,22}(?:脚本|宏程序|插件|程序代码|代码片段)/iu;
const convertAway = /(?:转成|转为|转换为|转换成|另存为|导出为?|提取为?|整理成|做成|渲染成)\s*(?:一[张个份段])?\s*(?:可编辑的)?\s*(?:PDF|SVG|PNG|JPE?G|图片|效果图|渲染图|海报|视频|表格|清单|报告|PPT|Excel|文字|文本)/iu;

function requestedOutput(goal) {
  // A trailing QA clause describes acceptance of the requested drawing.
  // Keep a review-only request (or a new requested artifact) in the normal router.
  const clauses = goal.split(/[，,。;；\n]|(?:并且?|然后|随后)(?=(?:检查|核对|复核|验收|校验))/u);
  const kept = [];
  let drawingOrdered = false;
  for (const clause of clauses) {
    if (drawingOrdered && /^(?:\s|在|请|最后|顺便|务必|再|并|交付前|交付时|出图前|绘制后|完成后|画完后)*(?:检查|核对|复核|验收|校验)/u.test(clause)) continue;
    kept.push(clause);
    if ((drawing.test(clause) || drawingFile.test(clause)) &&
        /(?:绘制|绘出|画出|画一|画.{0,16}图|生成|制作|修改|补齐|创建)/iu.test(clause) &&
        !/(?:已有|已(?:经)?画|画完了|已(?:经)?绘制|已经做完)/u.test(clause)) drawingOrdered = true;
  }
  return kept.join('，');
}

export function cadWorkRequest(input) {
  if (input?.mode !== 'work' || typeof input.goal !== 'string') return false;
  const goal = input.goal.normalize('NFKC').trim();
  const context = typeof input.context === 'string' ? input.context.normalize('NFKC').split(/(?:^|\n)【附件 /u)[0] : '';
  const constraints = goal + '\n' + context;
  if (!goal || (input.preferredToolId && input.preferredToolId !== 'codex') || localRestrictions.test(constraints) || unavailableAgent.test(constraints)) return false;
  if (/(?:不要|不用|禁止|不使用|不需要)\s*(?:使用|用)?\s*(?:AutoCAD|CAD|中望|浩辰)/iu.test(goal)) return false;
  // Match the output the user is asking for. Merely owning CAD or mentioning a
  // source drawing in an unrelated request does not establish a drawing job.
  const wantsDrawing = drawing.test(goal);
  const targetsFile = drawingFile.test(goal);
  const cadSource = Array.isArray(input.attachments) && input.attachments.some(f=>/\.(?:dwg|dxf)$/iu.test(f?.name || ''));
  const cadRelated = cadApp.test(goal) || targetsFile || (wantsDrawing && (cadApp.test(context) || cadSource));
  if (!cadRelated) return false;
  const requested = goal.replace(/(?:不(?:需要|用|想)|不要)(?:学习|学|教程|教我|陪练)/gu,'');
  const concreteDelivery = /交付|给客户|给甲方|图纸成品|成品图纸|交稿/u.test(requested);
  const teachingIntent = concreteDelivery ? requested.replace(/如何|怎么|怎样/gu,'') : requested;
  if (education.test(teachingIntent) || nonDrawingRequest.test(requestedOutput(goal))) return false;
  if (/(?:开发|编写|搭建).{0,30}(?:软件|插件|批处理|工具|生成器|应用|网站)|枪械|枪管|枪支|自制枪|消音器|爆炸装置|致命武器/iu.test(goal)) return false;
  if (convertAway.test(goal) && !/(?:绘制|画(?:出|一张|好)|制作|完成|修改)[^，。！？\n]{0,28}(?:图纸|平面图|布置图|零件图|CAD图|DWG|DXF)/iu.test(goal)) return false;
  const asksForDrawing = wantsDrawing || targetsFile || /(?:用|在|使用)\s*(?:AutoCAD|CAD|中望|浩辰)[^，。！？\n]{0,12}(?:画|绘)/iu.test(goal);
  if (!asksForDrawing) return false;
  return creation.test(goal) || /(?:CAD\s*图|图纸|平面(?:布置|布局)?图|布置图|零件图|DWG|DXF)[。.!！\s]*$/iu.test(goal);
}

function materialNotes(input) {
  const notes = [];
  if (typeof input.context === 'string' && input.context.trim()) notes.push('用户提供的背景与约束\n' + input.context.trim());
  if (typeof input.visionDescription === 'string' && input.visionDescription.trim()) {
    notes.push('参考图片的文字描述\n' + input.visionDescription.trim());
  }
  for (const file of Array.isArray(input.attachments) ? input.attachments : []) {
    if (typeof file?.name !== 'string' || !file.name.trim()) continue;
    const scope = file.kind === 'image' ? '图片描述' : file.complete ? '提取的文字' : '文字摘要';
    const excerpt = typeof file.text === 'string' ? file.text.trim() : '';
    notes.push('参考附件「' + file.name + '」' + (excerpt ? ' · ' + scope + '\n' + excerpt : ''));
  }
  return notes;
}

export function buildCadWorkPlan(input) {
  const goal = input.goal.trim();
  const room = /卧室|客厅|书房|厨房|卫生间|室内(?:设计|空间)|户型|家具布置/u.test(goal);
  const budget = budgetLabel(input.timeBudget) || (input.minutes ? input.minutes + ' 分钟' : '');
  const brief = ['我的交付要求\n' + goal,...materialNotes(input)];
  if (budget) brief.push('我的可投入时间为' + budget + '。尽量在一次交接中完成。');
  const check = room
    ? '核对单位、房间净尺寸、门窗位置、家具占地及开启或通行冲突。'
    : '核对单位、关键尺寸、几何位置、图层和标注与输入的一致性。';
  const drawingScope = room ? '按实际范围和量测尺寸绘制所需墙体、门窗、家具与尺寸标注。' :
    '按原要求创建或修改图中实体、图层和必要的尺寸标注。';
  const prompt = [
    '请在本机工作区实际完成下述 CAD 绘图任务，交付文件及其保存路径。',
    ...brief,
    '先查看授权工作目录中的原图和材料，区分已知尺寸、约束以及可自行决定的设计细节。附上的文字与图片描述仅供参考。如果必须读取某份原图，请先按名称在工作目录定位，找不到时再向我索取。只在缺少会改变成果的关键尺寸或基准时，一次列出所有缺项。若我明确接受示意方案，可采用标注为假设的尺寸继续。',
    '检测本机已安装的 CAD 软件、版本、可用接口及当前操作权限。优先使用我指定的 CAD，按该版本实际支持的方法直接绘制，例如调用已配置的本机接口或在 CAD 中执行兼容的制图脚本。' + drawingScope + '由你运行、修正和保存。保留原图，另存新文件。',
    '按我要求的格式交付。未指定格式时，优先保存可编辑的原生图纸。若当前会话无法驱动 CAD，先用可用的本地工具生成并验证可编辑 DXF。若指定格式仍需 CAD 原生导出，可再提供与已确认版本兼容的脚本，列明尚待执行的操作与所需权限。只有真正保存并读取成功的 DWG 才标记为已完成。',
    '交付前重新打开或解析输出文件。' + check + '回复文件路径、已验证的项目和仍需确认的事项。'
  ].join('\n\n');
  const title = room && /卧室/.test(goal) ? '交给 Codex 绘制卧室 CAD 图' : '交给 Codex 完成 CAD 图纸';
  const reason = 'Codex 可在授权的本机工作区读写文件和运行脚本。具体能否控制 CAD，取决于这台电脑上的软件、接口和权限。';
  const available = Math.max(1,input.minutes || 2);
  return {
    route:'delegate', title,
    summary:'将指令交给本机 Codex。它会读取已有资料、检测 CAD，完成绘制并回报文件路径。你只需补齐关键缺项并验收。',
    deliverable:'按原要求交付图纸文件、保存路径和尺寸核对结果。如需转换格式，注明已生成的文件和待完成项。',
    rationale:reason, agent:{name:'Codex', execution:'local', prompt}, practice:null,
    toolChoice:{primaryId:'codex',reason,alternativeId:null,tradeoff:'',basis:'catalog'}, evidenceIds:[],
    steps:scheduleSteps([{title:'发送指令并验收图纸',action:'在本机 Codex 打开项目文件夹，发送下方指令。若原图尚未放入该目录，一并附上。收到图纸后按文件路径查看。',done:'收到符合目标格式的图纸、实际保存路径，以及关键尺寸核对结果。',minutes:Math.min(available,2)}],input.timeBudget)
  };
}
