// A product is the identity on the card. Each underlying entry keeps its own
// planner ID, launch destination, source and limitations.
const products = [
  ['chatgpt','ChatGPT',{gpt:'写作与推理','chatgpt-research':'深度研究',study:'学习辅导','gpt-image':'图像生成与编辑','chatgpt-data':'数据分析'}],
  ['claude','Claude',{claude:'长文写作'}],
  ['deepseek','DeepSeek',{deepseek:'中文推理'}],
  ['qwen','通义千问',{qwen:'文本与图文理解','qwen-image':'图像编辑'}],
  ['doubao','豆包',{doubao:'中文问答'}],
  ['glm','智谱 GLM',{glm:'复杂推理'}],
  ['kimi','Kimi',{kimi:'长文档'}],
  ['gemini','Gemini',{'gemini-video':'视频理解','nano-banana':'图像生成与编辑'}],
  ['perplexity','Perplexity',{perplexity:'联网研究'}],
  ['elicit','Elicit',{elicit:'文献研究'}],
  ['grok','Grok',{'grok-search':'网页搜索'}],
  ['notebooklm','Gemini Notebook',{notebook:'资料学习'}],
  ['codex','Codex',{codex:'代码执行'}],
  ['claude-code','Claude Code',{'claude-code':'终端编程'}],
  ['grok-build','Grok Build',{cursor:'代码编辑'}],
  ['workbuddy','WorkBuddy',{workbuddy:'办公自动化'}],
  ['copilot','Microsoft 365 Copilot',{'copilot-excel':'Excel 数据分析','copilot-ppt':'PowerPoint 演示'}],
  ['mistral-ocr','Mistral OCR',{'mistral-ocr':'文档识别'}],
  ['hunyuan-ocr','混元 OCR',{'hunyuan-ocr':'文档识别'}],
  ['jimeng','即梦 AI',{seedream:'图片创作',seedance:'视频生成'}],
  ['midjourney','Midjourney',{midjourney:'图像创作'}],
  ['firefly','Adobe Firefly',{firefly:'局部编辑'}],
  ['kling','可灵 AI',{kling:'视频生成'}],
  ['veo','Google Flow',{veo:'Veo 视频生成'},['Veo 视频生成']],
  ['wan','通义万相',{wan:'视频生成'}],
  ['hailuo','海螺 AI',{hailuo:'视频生成'}],
  ['runway','Runway',{runway:'视频编辑'}],
  ['capcut','CapCut',{capcut:'转录剪辑'}],
  ['heygen','HeyGen',{heygen:'视频译配'}],
  ['suno','Suno',{suno:'音乐创作'}],
  ['elevenlabs','ElevenLabs',{'eleven-music':'音乐创作','eleven-voice':'语音合成',scribe:'录音转写','sound-effects':'音效设计'}],
  ['minimax-speech','MiniMax Speech',{'minimax-speech':'语音合成'}],
  ['meshy','Meshy',{meshy:'三维资产'}],
  ['tripo','Tripo Studio',{tripo:'三维资产'}],
  ['hunyuan3d','混元 3D',{hunyuan3d:'三维资产'}],
  ['gamma','Gamma',{gamma:'演示文稿'}],
  ['recraft','Recraft',{recraft:'矢量设计'}],
  ['flux','FLUX',{flux:'产品摄影'}],
  ['deepl','DeepL',{deepl:'文档翻译'}],
  ['wolfram','Wolfram|Alpha',{wolfram:'数学计算'}],
  ['ollama','Ollama',{'local-qwen':'本地推理'}],
];

const owners = new Map();
for (const [key,name,labels,extraTags] of products) {
  for (const [id,specialty] of Object.entries(labels)) owners.set(id,{key,name,specialty,extraTags});
}

export function directoryEntries(tools) {
  return tools.map(tool => {
    const {key,name,specialty,extraTags = []} = owners.get(tool.id) ?? {key:tool.id,name:tool.name,specialty:tool.category};
    return {...tool,productId:key,productName:name,specialty,cardTags:[...new Set([...extraTags,...tool.capabilities])]};
  });
}

export function groupMatches(entries, matches, allowedFormats) {
  const groups = new Map();
  for (const tool of matches) {
    if (!groups.has(tool.productId)) groups.set(tool.productId,{
      id:tool.productId,name:tool.productName,match:tool,variants:[],multiple:false
    });
  }
  const totals = new Map();
  for (const tool of entries) {
    const group = groups.get(tool.productId);
    if (!group) continue;
    totals.set(group,(totals.get(group) || 0) + 1);
    if (!allowedFormats || tool.artifacts.some(x=>allowedFormats.includes(x))) group.variants.push(tool);
  }
  for (const [group,total] of totals) group.multiple = total > 1;
  return [...groups.values()];
}
