#!/usr/bin/env ts-node

/**
 * Liest LaTeX-Code, findet Tabellenzeilen der Form
 *   S1  & Satz ... & NA \\
 *   SII & Satz ... & NA \\
 *   SEE & Satz ... & NA \\
 *   SL  & Satz ... & NA \\
 * und ersetzt "NA" im dritten Feld durch die Tokenanzahl
 * (cl100k_base, via tiktoken).
 *
 * Zusätzlich wird die Zeile
 *   \textbf{Gesamt} & & \textbf{NA}
 * durch die Summe der Tokens in dieser Tabelle ersetzt.
 */

import { readFileSync } from "fs";
import { stdin as input, stdout as output } from "process";
import { get_encoding } from "tiktoken";

// --- Hilfsfunktion: stdin lesen, falls kein Dateiname übergeben wurde ---
function readStdin(): Promise<string> {
  return new Promise(resolve => {
    let data = "";
    input.setEncoding("utf8");
    input.on("data", chunk => (data += chunk));
    input.on("end", () => resolve(data));
  });
}

async function main() {
  const maybePath = process.argv[2];

  let latexSource: string;
  if (maybePath) {
    latexSource = readFileSync(maybePath, "utf8");
  } else {
    latexSource = await readStdin();
  }

  // cl100k_base-Encoding laden
  const enc = get_encoding("cl100k_base");

  // Alle Tabellenblöcke finden: \begin{table}[H] ... \end{table}
  const tableRegex = /\\begin{table}[\s\S]*?\\end{table}/g;

  const processedLatex = latexSource.replace(tableRegex, tableBlock => {
    let tableTotal = 0;

    // Zeilen matchen: erste Spalte = Satz-ID, zweite = Satz, dritte = NA
    // Labels: S1..S9, SII, SEE, SL (und optional SE für alte Versionen)
    const rowRegex =
      /(S[0-9]+|SII|SEE|SE|SL)\s*&\s*([^&]+?)\s*&\s*NA\s*\\\\/g;

    let replacedTable = tableBlock.replace(
      rowRegex,
      (match, label: string, sentence: string) => {
        const tokenCount = enc.encode(sentence.trim()).length;
        tableTotal += tokenCount;

        // Original-Label und -Satz bleiben unverändert, nur NA -> Zahl
        return `${label} & ${sentence} & ${tokenCount} \\\\`;
      }
    );

    // Gesamt-Zeile ersetzen: \textbf{Gesamt} & & \textbf{NA}
    const totalRegex =
      /(\\textbf\{Gesamt\}\s*&\s*&\s*\\textbf\{)NA(\})/;

    replacedTable = replacedTable.replace(
      totalRegex,
      `$1${tableTotal}$2`
    );

    return replacedTable;
  });

  // Encoder freigeben
  enc.free();

  output.write(processedLatex);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
