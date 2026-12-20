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

  for (const rawLine of notation.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const standaloneSection = line.match(/^([A-Za-z0-9][A-Za-z0-9_-]*):\s*$/);
    if (standaloneSection) {
      currentSection = standaloneSection[1];
      sectionPending = true;
      continue;
    }

    line = line.replace(/^\|\s+(?!:)/, '').trim();

    const lineRepeatStart = line.startsWith('|:');
    if (lineRepeatStart) line = line.slice(2).trim();

    const lineRepeatEnd = line.endsWith(':|');
    if (lineRepeatEnd) line = line.slice(0, -2).trim();

    const measureParts = line.split('|');
    let firstMeasureAdded = false;
    for (let partIndex = 0; partIndex < measureParts.length; partIndex++) {
      let measureText = measureParts[partIndex].trim();
      if (!measureText) continue;

      const sectionMatch = measureText.match(/^([A-Za-z0-9][A-Za-z0-9_-]*):\s*(.*)$/);
      if (sectionMatch) {
        currentSection = sectionMatch[1];
        sectionPending = true;
        measureText = sectionMatch[2].trim();
      }

      if (!measureText) continue;

      const repeatStart = lineRepeatStart && !firstMeasureAdded;
      firstMeasureAdded = true;
      const repeatEnd = lineRepeatEnd && partIndex === measureParts.length - 1;

      let ending: 1 | 2 | undefined;
      const endingMatch = measureText.match(/^([12])\.\s*(.*)$/);
      if (endingMatch) {
        currentEnding = Number(endingMatch[1]) as 1 | 2;
        ending = currentEnding;
        measureText = endingMatch[2].trim();
      } else {
        ending = currentEnding;
      }

      if (!measureText) continue;
      const chords = measureText.split(/\s+/).filter(Boolean);
      if (chords.length) {
        measures.push({
          chords,
          ...(sectionPending && currentSection ? { sectionLabel: currentSection } : {}),
          ...(repeatStart ? { repeatStart: true } : {}),
          ...(repeatEnd ? { repeatEnd: true } : {}),
          ...(ending ? { ending } : {})
        });
        sectionPending = false;
      }
    }

    if (lineRepeatEnd) currentEnding = undefined;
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

      for (const item of common) {
        expanded.push({ ...item, repeatPass: 1, sourceMeasureIndex: index + block.indexOf(item) });
      }
      for (const item of ending1) {
        expanded.push({ ...item, ending: 1, repeatPass: 1, sourceMeasureIndex: index + block.indexOf(item) });
      }

      for (const item of common) {
        expanded.push({ ...item, repeatPass: 2, sourceMeasureIndex: index + block.indexOf(item) });
      }
      for (const item of ending2) {
        expanded.push({ ...item, ending: 2, repeatPass: 2, sourceMeasureIndex: index + block.indexOf(item) });
      }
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
