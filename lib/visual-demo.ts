export const VISUAL_ITEM_CAP = 24;

export type VisualGroup = {
  count: number;
  taken: number;
};

export type VisualPie = {
  filled: number;
  parts: number;
  label: string;
};

export type VisualDemo = {
  kind: "share" | "join" | "fractions" | "count";
  caption: string;
  groups: VisualGroup[];
  leftover: number;
  pies: VisualPie[];
  shape: "lily" | "dot";
};

function empty(kind: VisualDemo["kind"], caption: string, shape: VisualDemo["shape"]): VisualDemo {
  return { kind, caption, groups: [], leftover: 0, pies: [], shape };
}

function unitWord(text: string): string {
  const match = text.match(/[朵個枝粒隻本條件包]/);
  return match?.[0] ?? "個";
}

function containerWord(text: string): string {
  if (text.includes("桶")) return "桶";
  if (text.includes("袋")) return "袋";
  if (text.includes("盒")) return "盒";
  if (text.includes("排")) return "排";
  return "組";
}

function shareDemo(text: string, total: number, size: number): VisualDemo | null {
  if (!Number.isInteger(total) || !Number.isInteger(size)) return null;
  if (size < 1 || size > 12 || total < 1 || total > 999) return null;
  const fullGroups = Math.floor(total / size);
  const remainder = total % size;
  if (fullGroups < 1) return null;
  const unit = unitWord(text);
  const container = containerWord(text);
  const caption = `${total} ${unit}，每 ${size} ${unit}一${container}`;
  const exact = fullGroups * size + remainder <= VISUAL_ITEM_CAP && fullGroups <= 6;
  const shownGroups = exact ? fullGroups : Math.min(fullGroups, 2);
  const groups = Array.from({ length: shownGroups }, () => ({ count: size, taken: 0 }));
  const drawn = groups.reduce((sum, group) => sum + group.count, 0);
  const leftover = exact && remainder > 0 && drawn + remainder <= VISUAL_ITEM_CAP ? remainder : 0;
  const partial = !exact || leftover !== remainder;
  return {
    kind: "share",
    caption: partial ? `${caption}。圖入面先畫一部分。` : caption,
    groups,
    leftover,
    pies: [],
    shape: "lily",
  };
}

function fractionPies(text: string): VisualPie[] {
  const pies: VisualPie[] = [];
  for (const match of text.matchAll(/(\d+)\s*\/\s*(\d+)/g)) {
    const filled = Number(match[1]);
    const parts = Number(match[2]);
    if (parts < 2 || parts > 12 || filled < 1 || filled > parts) continue;
    pies.push({ filled, parts, label: `${match[1]}/${match[2]}` });
    if (pies.length >= 2) break;
  }
  return pies;
}

function joinPair(left: number, right: number, caption: string, taken = 0): VisualDemo {
  const groups: VisualGroup[] = [];
  let partial = false;
  const push = (count: number, take: number) => {
    if (count <= VISUAL_ITEM_CAP) {
      groups.push({ count, taken: Math.min(take, count) });
      return;
    }
    partial = true;
    groups.push({ count: 8, taken: take > 0 ? 3 : 0 });
  };
  push(left, taken);
  if (right > 0 && taken === 0) push(right, 0);
  return {
    kind: "join",
    caption: partial ? `${caption}。圖入面先畫一部分。` : caption,
    groups,
    leftover: 0,
    pies: [],
    shape: "dot",
  };
}

/** A picture of the question. The caption uses the question's own numbers and never states the answer. */
export function demoFromQuestion(question: string): VisualDemo {
  const text = question.trim();
  const divided = text.match(/(\d+)\s*[÷/]\s*(\d+)/);
  const grouped = text.match(/(\d+)\s*(?:朵|個|枝|粒|隻|本|條|件|包).{0,16}每\s*(\d+)/);
  const wantsShare = /商|餘|除|每|÷/.test(text);
  if (divided && (text.includes("÷") || wantsShare)) {
    const total = Number(divided[1]);
    const size = Number(divided[2]);
    const slashIsFraction = text.includes("/") && !text.includes("÷") && total <= size;
    if (!slashIsFraction) {
      const shared = shareDemo(text, total, size);
      if (shared) return shared;
    }
  }
  if (grouped && wantsShare) {
    const shared = shareDemo(text, Number(grouped[1]), Number(grouped[2]));
    if (shared) return shared;
  }

  const pies = fractionPies(text);
  if (pies.length > 0 && !text.includes("÷")) {
    return {
      kind: "fractions",
      caption: pies.map((pie) => pie.label).join(" 同 "),
      groups: [],
      leftover: 0,
      pies,
      shape: "dot",
    };
  }

  const plus = text.match(/(\d+)\s*[+＋]\s*(\d+)/);
  if (plus) {
    return joinPair(Number(plus[1]), Number(plus[2]), `${plus[1]} 同 ${plus[2]} 擺埋一齊`);
  }
  const minus = text.match(/(\d+)\s*[-－−]\s*(\d+)/);
  if (minus) {
    const left = Number(minus[1]);
    const right = Number(minus[2]);
    return joinPair(left, 0, `${minus[1]} 個，拿走 ${minus[2]} 個`, Math.min(right, left));
  }
  const times = text.match(/(\d+)\s*[×xX*＊]\s*(\d+)/);
  if (times) {
    const groups = Number(times[1]);
    const each = Number(times[2]);
    if (groups >= 1 && groups <= 8 && each >= 1 && each <= 12 && groups * each <= VISUAL_ITEM_CAP) {
      return {
        kind: "join",
        caption: `${times[1]} 組，每組 ${times[2]} 個`,
        groups: Array.from({ length: groups }, () => ({ count: each, taken: 0 })),
        leftover: 0,
        pies: [],
        shape: "dot",
      };
    }
    if (groups >= 1 && each >= 1) {
      return {
        kind: "join",
        caption: `${times[1]} 組，每組 ${times[2]} 個。圖入面先畫一部分。`,
        groups: [{ count: Math.min(each, 8), taken: 0 }],
        leftover: 0,
        pies: [],
        shape: "dot",
      };
    }
  }

  const numbers = [...text.matchAll(/\d+/g)].map((match) => Number(match[0])).filter((value) => value > 0 && value <= 20);
  const count = numbers[0] ?? 5;
  return {
    ...empty("count", "數一數", "dot"),
    groups: [{ count, taken: 0 }],
  };
}
