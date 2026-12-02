// Render common structures in model output. All supplied text stays in text nodes.
function inline(parent, text) {
  for (const part of text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)) {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const strong = document.createElement("strong");
      strong.textContent = part.slice(2, -2);
      parent.append(strong);
    } else if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const code = document.createElement("code");
      code.textContent = part.slice(1, -1);
      parent.append(code);
    } else parent.append(part);
  }
}

const heading = /^\s{0,3}#{1,6}\s+(.+)$/;
const label = /^【([^】\n]{1,50})】(.*)$/;
const item = /^\s*(?:([-*•])\s+|(\d{1,3})(?:\.(?!\d)|[、)])\s*)(.+)$/;
const fence = /^\s{0,3}```/;
const tableBar = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const cells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());

export function renderDocument(host, value) {
  const root = document.createDocumentFragment();
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  const isTable = i => lines[i].includes("|") && tableBar.test(lines[i + 1] || "");
  function block(tag, text, parent = root) {
    const node = document.createElement(tag);
    inline(node, text);
    parent.append(node);
    return node;
  }
  let i = 0;
  while (i < lines.length) {
    const line = lines[i++];
    if (!line.trim()) continue;
    if (fence.test(line)) {
      const source = [];
      while (i < lines.length && !fence.test(lines[i])) source.push(lines[i++]);
      if (i < lines.length) i++;
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = source.join("\n");
      pre.append(code);
      root.append(pre);
      continue;
    }
    if (isTable(i - 1)) {
      const scroller = document.createElement("div");
      scroller.className = "result-table";
      const table = document.createElement("table");
      const head = table.createTHead().insertRow();
      for (const cell of cells(line)) block("th", cell, head).scope = "col";
      const body = table.createTBody();
      i++;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        const row = body.insertRow();
        for (const cell of cells(lines[i++])) inline(row.insertCell(), cell);
      }
      scroller.append(table);
      root.append(scroller);
      continue;
    }
    const title = line.match(heading) || line.match(label);
    if (title) {
      block("h3", title[1]);
      if (title[2]?.trim()) block("p", title[2].trim());
      continue;
    }
    let match = line.match(item);
    if (match) {
      const ordered = Boolean(match[2]);
      const list = document.createElement(ordered ? "ol" : "ul");
      do {
        const entry = block("li", match[3], list);
        if (ordered) entry.value = Number(match[2]);
        match = i < lines.length && lines[i].match(item);
        if (!match || Boolean(match[2]) !== ordered) break;
        i++;
      } while (true);
      root.append(list);
      continue;
    }
    const paragraph = [line];
    while (i < lines.length && lines[i].trim() && ![heading,label,item,fence].some(re => re.test(lines[i])) && !isTable(i)) paragraph.push(lines[i++]);
    block("p", paragraph.join("\n"));
  }
  host.replaceChildren(root);
}
