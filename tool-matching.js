import {cadWorkRequest} from './cad-work.js';

// Most specific deliverable first. A tool that can describe an artifact doesn't automatically produce it.
const formats = [
  ['dub', /口型同步|视频翻译|翻译.{0,6}视频.{0,6}(配音|口型)/i],
  ['transcribe', /逐字稿|听写|转录|转写|字幕文件|\.srt\b|音频转文字|会议录音.{0,8}(文字|说话人)|speech.to.text/i],
  ['sfx', /音效|拟音|环境音|环境声采样|sound effects?/i],
  ['vector', /矢量图|矢量标志|矢量插画|\bsvg\b/i],
  ['3d', /三维(资产|模型|网格|建模)|3d.{0,4}(模型|建模|资产|网格|mesh)|图生3d|生成.{0,8}(glb|fbx)|\.glb\b/i],
  ['ocr', /扫描件|扫描版|文字识别|\bocr\b|图片转文字|票据识别/i],
  ['translate', /翻译|译成|译为|中译英|英译中|本地化译稿/i],
  ['video-edit', /(视频|片段|素材|口播).{0,9}(剪辑|剪成|剪出|剪短|换背景|替换背景|抹除|加字幕)|剪辑|剪片|剪成.{0,8}(短片|成片)|删除停顿|剪掉|剪去/i],
  ['multimodal', /(理解|分析|看懂|总结|解读|识别).{0,8}(视频|画面|图片)|视频.{0,8}(理解|问答|时间戳摘要)|镜头问答/i],
  ['image-edit', /修图|改图|抠图|局部重绘|扩图|给.{0,8}(图|照片).{0,5}换|照片.{0,8}(背景|替换|去除)|去除水印|换背景/i],
  ['code', /仓库|代码库|单元测试|调试|修复.{0,8}(bug|测试|代码)|实现.{0,8}(功能|接口)|写.{0,5}(程序|脚本程序|代码)|(?:python|powershell|javascript).{0,10}脚本|重构|开发.{0,9}(软件|应用|插件|网站)/i],
  ['spreadsheet', /电子表格|工作簿|excel|csv|数据透视|统计分析|可视化图表|数据分析/i],
  ['slides', /幻灯片|演示文稿|\.pptx\b|ppt/i],
  ['math', /积分|导数|特征值|特征向量|微分方程|矩阵求逆/i],
  ['video', /生成.{0,9}(视频|短片|短剧|镜头)|图生视频|文生视频|宣传片|广告片|视频|短片|运镜|动起来|动画/i],
  ['voice', /文字转语音|语音合成|配音|旁白音频|有声书|朗读|播报|人声录音|text.to.speech/i],
  ['music', /音乐|歌曲|曲子|作曲|谱曲|旋律|人声伴奏|配乐|背景乐|伴奏|纯器乐|歌声/i],
  ['image', /绘制|制图|插画|海报|主视觉|画一|图片|绘画|商品图|产品图|封面|分镜图|参考图|文生图/i],
  ['research', /调研|研究报告|系统综述|查证|检索|核实资料|调查报告|文献|竞品分析/i],
  ['learn', /备考|复习|闭卷|陪练|小测|闪卡|自测/i],
  ['office', /周报|月报|文档|批量整理|汇总.{0,5}(文件|报表)|会议纪要|办公/i]
];

const formatKeys = new Set(['text','cad', ...formats.map(([key]) => key)]);

function normalized(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().trim();
}

function outputGoal(value) {
  // Isolate the requested output in transformations such as “将视频转成分镜脚本”.
  const text = normalized(value).replace(/(?:不用|无需|不要|别再|不需要)[^，,。；;！!\n]*/g, '');
  const ending = text.split(/(?:最终交付物[为是：:]?|最终输出[为：:]?|最后交付[为：:]?|整理成|转换成|转成|做成|导出为|只需要|只需输出|只要)/).at(-1).trim();
  return ending || text;
}

// Photo edits often describe the scene and the change without saying “修图”.
const existingImageEdit = /(?:效果图|原图|照片|这张图|这幅图|现有图像|室内图|产品图|商品图|参考图|图片).{0,65}(?:软装|添加|加[上入些点个]|加一|放进|放上|摆上|摆放|放置|移除|去掉|换成|换为|改成|改为|替换|擦除)|(?:加上|加入|添加|放进|放入|放到|摆进|合成到).{0,25}(?:效果图|原图|照片|这张图|产品图)/u;

function literalFormat(goal) {
  // Writing ABOUT a medium is a text output, including prompts intended to be sent to another tool.
  if (/(视频脚本|短视频脚本|分镜脚本|拍摄脚本|口播稿|旁白稿|配音稿|歌词草稿|歌词文本|海报文案|视频文案|创作说明|提示词|提示语)/.test(goal) ||
      /(?:视频|短片|广告|短剧|电影).{0,14}(?:脚本|大纲|文案)|(?:写|起草|撰写).{0,8}(?:解说词|脚本文案|教程|文案)/.test(goal) ||
      /(?:写|创作|改写|翻译).{0,8}歌词(?:[。，,；;！!？?\s]|$)/.test(goal)) {
    // When rendering is a later, explicit action, the render is the output.
    const render = goal.match(/(?:再|接着|并|然后|生成|渲染|拍成|制作成)(?:一[段部个张首条])?(?:完整的?)?(成片|短片|视频|图片|海报|歌曲|配乐|音频)(?:文件)?(?:[。！!\s]|$)/);
    if (render) return {成片:'video',短片:'video',视频:'video',图片:'image',海报:'image',歌曲:'music',配乐:'music',音频:'voice'}[render[1]];
    return 'text';
  }
  const format = formats.find(([,pattern]) => pattern.test(goal))?.[0] || '';
  return (!format || format === 'image') && existingImageEdit.test(goal) ? 'image-edit' : format;
}

function taskFormat(goal) {
  if (/(?:录音|音频|语音).{0,15}(?:转成|转为|整理成|转写成|转).{0,6}(?:逐字稿|文字|文本)/u.test(goal) &&
      !/(?:总结|摘要|纪要|提炼|要点)/u.test(goal)) return 'transcribe';
  const format = literalFormat(outputGoal(goal)) || literalFormat(goal);
  return format === 'image' && existingImageEdit.test(goal) ? 'image-edit' : format;
}

function preferredAffordances(request, goal) {
  if (cadWorkRequest(request)) return ['cad'];
  const modelFormat = formatKeys.has(request.artifact) ? request.artifact : '';
  const delegated = goal.match(/(?:让它|交给(?:办公\s*)?(?:agent|智能体|codex|workbuddy)).{0,8}(读取|制作|生成|处理|整理|编写|运行)(.+)/i);
  const task = delegated ? delegated[1] + delegated[2] : goal;
  const literal = taskFormat(task);
  // For ambiguous wording the intent model sees the full task. Refine its coarser categories
  // where there is a more exact concrete artifact, such as SVG, subtitles, or a slide deck.
  const refinements = {
    text:['translate','math'], office:['spreadsheet','slides','ocr'], image:['image-edit','vector'],
    video:['video-edit','dub','multimodal'], 'video-edit':['dub','transcribe'],
    voice:['transcribe','sfx'], music:['sfx'], multimodal:['ocr','transcribe']
  };
  let artifact = modelFormat && modelFormat !== 'learn' ? modelFormat : literal || 'text';
  const handoffPrompt = ['external','task','mixed'].includes(request.intent) &&
    modelFormat && modelFormat !== 'text' && /提示词|提示语|执行指令/.test(goal);
  if ((literal === 'text' && !handoffPrompt) || refinements[artifact]?.includes(literal)) artifact = literal;
  return request.mode === 'learn' ? [...new Set(['learn', artifact])] : [artifact];
}

const domestic = new Set(['深度求索','阿里巴巴','字节跳动','腾讯','快手','MiniMax','智谱','月之暗面']);
const localIds = new Set(['local-qwen','hunyuan3d','hunyuan-ocr']);
const desktopAgents = new Set(['codex','workbuddy','claude-code','cursor']);
function excludedAgents(environment) {
  const names = new Set();
  for (const match of environment.matchAll(/(?:不用|不要用|不使用|不允许|不得|禁用|禁止|无法|不能|不可|没法|排除)\s*(?:再用|使用|访问|调用|登录|接入|运行|启用|用)?\s*(codex|claude\s*code|workbuddy|工作搭子|cursor|grok\s*build)|(codex|claude\s*code|workbuddy|工作搭子|cursor|grok\s*build)\s*(?:不可用|用不了|无法访问|不能使用|被禁用)/giu)) {
    names.add((match[1] || match[2]).replace(/\s/g,''));
  }
  return names;
}
const excludesChatGPT = /(?:不用|不想用|无法(?:访问|使用)|不能用|禁用|排除|不要用|没有.{0,3}账号.{0,3}(?:可用)?)\s*(?:chatgpt|gpt\s*image)|(?:chatgpt|gpt\s*image).{0,6}(?:用不了|无法使用|不可用|被禁用)/i;

export function conversationalImageEditFor(tools, request) {
  if (request.mode === 'learn' || request.imageWorkflow === 'specialist' ||
      (request.preferredToolId && request.preferredToolId !== 'gpt-image')) return false;
  const goal = normalized(request.goal);
  if (!preferredAffordances(request, goal).includes('image-edit')) return false;
  const environment = [goal, normalized(request.context), normalized(request.existingTools)].join(' ');
  const constraints = environment.replace(/(?:不需要|无需|不用|不要)(?:可编辑的?|单独的?)?(?:蒙版|选区|分层|图层|psd|矢量|源文件)/gi, '');
  if (excludesChatGPT.test(environment) || /选区|遮罩|蒙版|图层|分层|源文件|矢量|工程文件|批量|脚本|自动化|印刷|出血|色彩配置|精确到像素|逐像素|像素级|离线|内网|本地部署|不出机|不能上传|不得上传|不能上云|国产|国内工具|国内模型|多参考图|\b(?:psd|svg|ai文件|cmyk|dpi|api|sdk)\b/i.test(constraints)) return false;
  return !tools.some(tool => tool.artifacts.includes('image-edit') && tool.id !== 'gpt-image' &&
    tool.aliases.some(alias => environment.includes(normalized(alias))));
}

const segmenter = new Intl.Segmenter('zh', {granularity:'word'});
function words(text) {
  return [...new Set([...segmenter.segment(text)].filter(t => t.isWordLike && t.segment.length > 1).map(t => t.segment))];
}

export function rankTools(tools, request, limit = tools.length) {
  const count = Math.min(tools.length, Math.max(0, Number.isFinite(limit) ? Math.trunc(limit) : 5));
  if (!count) return [];
  const goal = normalized(request.goal);
  const context = normalized(request.context);
  const formatsWanted = preferredAffordances(request, goal);
  const environment = [goal, context, normalized(request.existingTools)].join(' ');
  const knownTools = environment.replace(/(?:没有|没装|不用|无法使用|不想用|不要使用)[^，,。；;！!\n]*/g, '');
  const excluded = excludedAgents([goal, context.split(/(?:^|\n)【附件 /u)[0], normalized(request.existingTools)].join(' '));
  const offlineOnly = /(?:必须|仅限|只能|完全|要求|只用).{0,5}(?:离线|本地推理|本地部署)|(?:禁止|不得|不能)联网|(?:资料|数据|文件)(?:必须|要求)?(?:不出机|不能上传|不得离开设备|不能上云)|仅限内网/.test(environment);
  const domesticOnly = /(?:仅限|只允许|仅允许|仅使用|只能|只用|必须(?:使用)?).{0,3}(?:国产|国内厂商|国内(?:的)?(?:AI\s*)?(?:智能体|代理|agent|工具|模型))/iu.test(environment);
  const shortSession = Number.isFinite(request.minutes) && request.minutes > 0 && request.minutes <= 15;
  const terms = words(goal);
  const preferChatEdit = conversationalImageEditFor(tools, request);
  const ranked = [];
  for (const tool of tools) {
    if ((domesticOnly && !domestic.has(tool.maker)) || (offlineOnly && !localIds.has(tool.id))) continue;
    if (excluded.size && desktopAgents.has(tool.id) && tool.aliases.some(alias => excluded.has(normalized(alias).replace(/\s/g,'')))) continue;
    if (tool.id === 'gpt-image' && excludesChatGPT.test(environment)) continue;
    if (request.localApp === true && !desktopAgents.has(tool.id)) continue;
    const priority = request.localApp === true ? 0 : formatsWanted.findIndex(format => tool.artifacts.includes(format));
    if (priority < 0) continue;
    let score = priority === 0 ? 100 : 72;
    if (tool.artifacts[0] === formatsWanted[priority]) score += 5;
    for (const tag of tool.capabilities) {
      const value = normalized(tag);
      if (goal.includes(value)) score += 7;
      else if (context.includes(value)) score += 3;
    }
    const capabilities = normalized(tool.strength + ' ' + tool.capabilities.join(' '));
    score += Math.min(8,terms.filter(term => capabilities.includes(term)).length);
    const alreadyFamiliar = tool.aliases.some(alias => knownTools.includes(normalized(alias)));
    if (alreadyFamiliar) score += 13;
    if (shortSession && localIds.has(tool.id) && !alreadyFamiliar && !offlineOnly) score -= 10;
    if (request.preferredToolId === tool.id) score += 24;
    if (tool.id === 'gpt-image' && preferChatEdit) score += 22;
    ranked.push({tool, score});
  }
  ranked.sort((a,b) => b.score - a.score);
  return ranked.slice(0,count).map(item => item.tool);
}

const outputNames = {
  text:'文本', research:'研究资料', office:'办公文档', code:'代码', spreadsheet:'电子表格', slides:'演示文稿',
  image:'图片', 'image-edit':'已有图片编辑', vector:'矢量图', video:'视频成片', 'video-edit':'视频剪辑',
  voice:'配音', music:'音乐', sfx:'音效', dub:'视频译配', '3d':'三维资产', transcribe:'录音转写',
  multimodal:'图像与视频理解', learn:'学习练习', ocr:'文字识别', translate:'翻译', math:'数学计算', cad:'可编辑 CAD 图纸'
};
const crossLanguage = {
  image:'画图 生图 text to image', 'image-edit':'图像编辑 图片编辑 修图 image editing', video:'text to video',
  transcribe:'语音转文字 字幕 speech to text', voice:'text to speech', '3d':'建模 三维模型'
};

export function searchDirectory(tools, value, allowedFormats) {
  const q = normalized(value);
  const visible = tool => !allowedFormats || tool.artifacts.some(a => allowedFormats.includes(a));
  const scoped = tools.filter(visible);
  if (!q) return {items:scoped, output:'', task:''};
  const identity = tool => [tool.id, tool.name, tool.maker, tool.productName, ...(tool.aliases || [])].filter(Boolean).map(normalized);
  const exact = tools.filter(tool => identity(tool).includes(q));
  if (exact.length) return {items:exact.filter(visible), output:'', task:''};
  const format = cadWorkRequest({mode:'work',goal:q}) ? 'cad' : taskFormat(q);
  if (format) {
    const items = rankTools(tools, {mode:'work', goal:q, artifact:format}).filter(visible);
    const describesTask = /(?:帮我|学习|学会|制作|生成|处理|整理|转成|做成|写一|修复|给.+(?:加|改)|把|将|需要|想要|我要|添加|替换|做一)/u.test(q) && q.length > 4;
    return {items, output:outputNames[format], task:describesTask ? value.trim() : ''};
  }
  const terms = q.split(/\s+/).filter(Boolean);
  const ranked = [];
  for (const tool of scoped) {
    const names = identity(tool);
    const tags = [...tool.capabilities, tool.category, tool.specialty, ...tool.artifacts.flatMap(a => [a, outputNames[a], crossLanguage[a]])]
      .filter(Boolean).map(normalized);
    const corpus = [...names, ...tags, normalized(tool.strength)].join(' ');
    if (!terms.every(word => corpus.includes(word))) continue;
    const score = (names.some(name => name.startsWith(q)) ? 8 : 0) + (tags.includes(q) ? 4 : 0) +
      terms.filter(word => names.some(name => name.includes(word))).length;
    ranked.push({tool, score});
  }
  return {items:ranked.sort((a,b) => b.score - a.score).map(r => r.tool), output:'', task:''};
}
