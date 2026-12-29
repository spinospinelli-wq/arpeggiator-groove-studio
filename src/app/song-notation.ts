export interface SongMeasure {
  chords: string[];
  sectionLabel?: string;
  repeatStart?: boolean;
  repeatEnd?: boolean;
  ending?: 1 | 2;
}

export interface ExpandedMeasure extends SongMeasure {
  sourceMeasureIndex: number;
  repeatPass?: 1 | 2;
}

export interface SongNotation {
  measures: SongMeasure[];
  expandedMeasures: ExpandedMeasure[];
}

export function parseSongNotation(notation: string): SongNotation {
  const measures: SongMeasure[] = [];
  let currentSection: string | undefined;
  let sectionPending = false;
  let currentEnding: 1 | 2 | undefined;
  let repeatStartPending = false;

  const addMeasure = (rawMeasureText: string, repeatEnd = false) => {
    let measureText = rawMeasureText.trim();
    if (!measureText) return;

    const sectionMatch = measureText.match(/^([A-Za-z0-9][A-Za-z0-9_-]*):\s*(.*)$/);
    if (sectionMatch) {
      currentSection = sectionMatch[1];
      sectionPending = true;
      measureText = sectionMatch[2].trim();
    }

    if (!measureText) return;

    let ending: 1 | 2 | undefined;
    const endingMatch = measureText.match(/^([12])\.\s*(.*)$/);
    if (endingMatch) {
      currentEnding = Number(endingMatch[1]) as 1 | 2;
      ending = currentEnding;
      measureText = endingMatch[2].trim();
    } else {
      ending = currentEnding;
    }

    if (!measureText) return;
    const chords = measureText.split(/\s+/).filter(Boolean);
    if (!chords.length) return;

    measures.push({
      chords,
      ...(sectionPending && currentSection ? { sectionLabel: currentSection } : {}),
      ...(repeatStartPending ? { repeatStart: true } : {}),
      ...(repeatEnd ? { repeatEnd: true } : {}),
      ...(ending ? { ending } : {})
    });
    sectionPending = false;
    repeatStartPending = false;
  };

  for (const rawLine of notation.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const standaloneSection = line.match(/^([A-Za-z0-9][A-Za-z0-9_-]*):\s*$/);
    if (standaloneSection) {
      currentSection = standaloneSection[1];
      sectionPending = true;
      continue;
    }

    const barToken = /(\|:|:\||\|)/g;
    let textStart = 0;
    let measureText = '';

    for (const match of line.matchAll(barToken)) {
      const tokenIndex = match.index ?? 0;
      measureText += line.slice(textStart, tokenIndex);
      const token = match[1];

      if (token === '|:') {
        if (measureText.trim()) addMeasure(measureText);
        repeatStartPending = true;
        measureText = '';
      } else if (token === ':|') {
        addMeasure(measureText, true);
        measureText = '';
        currentEnding = undefined;
      } else {
        addMeasure(measureText);
        measureText = '';
      }

      textStart = tokenIndex + token.length;
    }

    measureText += line.slice(textStart);
    if (measureText.trim()) addMeasure(measureText);
  }

  return { measures, expandedMeasures: expandSongMeasures(measures) };
}

export function expandSongMeasures(measures: SongMeasure[]): ExpandedMeasure[] {
  const expanded: ExpandedMeasure[] = [];

  for (let index = 0; index < measures.length;) {
    const measure = measures[index];
    if (!measure.repeatStart) {
      expanded.push({ ...measure, sourceMeasureIndex: index });
      index++;
      continue;
    }

    let repeatEndIndex = index;
    while (repeatEndIndex < measures.length && !measures[repeatEndIndex].repeatEnd) repeatEndIndex++;
    if (repeatEndIndex >= measures.length) {
      expanded.push({ ...measure, sourceMeasureIndex: index });
      index++;
      continue;
    }

    const block = measures.slice(index, repeatEndIndex + 1);
    const ending1Index = block.findIndex(item => item.ending === 1);
    const ending2Index = block.findIndex(item => item.ending === 2);

    if (ending1Index < 0 && ending2Index < 0) {
      for (const repeatPass of [1, 2] as const) {
        block.forEach((item, offset) => expanded.push({
          ...item,
          repeatPass,
          sourceMeasureIndex: index + offset
        }));
      }
    } else {
      const firstBoundary = ending1Index >= 0 ? ending1Index : ending2Index;
      const common = block.slice(0, firstBoundary);
      const ending1 = ending1Index >= 0
        ? block.slice(ending1Index, ending2Index >= 0 ? ending2Index : block.length)
        : [];
      const ending2 = ending2Index >= 0
        ? block.slice(ending2Index)
        : [];

      common.forEach((item, offset) => {
        expanded.push({ ...item, repeatPass: 1, sourceMeasureIndex: index + offset });
      });
      ending1.forEach((item, endingOffset) => {
        expanded.push({
          ...item,
          ending: 1,
          repeatPass: 1,
          sourceMeasureIndex: index + firstBoundary + endingOffset
        });
      });

      common.forEach((item, offset) => {
        expanded.push({ ...item, repeatPass: 2, sourceMeasureIndex: index + offset });
      });
      ending2.forEach((item, endingOffset) => {
        expanded.push({
          ...item,
          ending: 2,
          repeatPass: 2,
          sourceMeasureIndex: index + (ending2Index >= 0 ? ending2Index : firstBoundary) + endingOffset
        });
      });
    }

    index = repeatEndIndex + 1;
  }

  return expanded;
}

export function serializeSongNotation(measures: SongMeasure[]): string {
  const lines: string[] = [];
  let currentSection: string | undefined;
  let lineMeasures: string[] = [];

  const flush = () => {
    if (!lineMeasures.length) return;
    lines.push('| ' + lineMeasures.join(' | '));
    lineMeasures = [];
  };

  measures.forEach((measure, index) => {
    if (measure.sectionLabel && measure.sectionLabel !== currentSection) {
      flush();
      if (lines.length) lines.push('');
      currentSection = measure.sectionLabel;
      lines.push(`${currentSection}:`);
    }

    let text = measure.chords.join(' ');
    if (measure.ending) text = `${measure.ending}. ${text}`;
    if (measure.repeatStart) text = `|: ${text}`;
    if (measure.repeatEnd) text = `${text} :|`;
    lineMeasures.push(text);

    if (index === measures.length - 1) flush();
  });

  return lines.join('\n');
}
