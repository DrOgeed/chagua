// Real choices by 39 people: Krajbich, Armel & Rangel (2010), Nature Neuroscience.
// Each rated a set of snacks and then chose between pairs of them. The file is
// fetched from the glamlab/gaze-bias-differences repository and is not kept here.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const URL = "https://raw.githubusercontent.com/glamlab/gaze-bias-differences/master/data/krajbich_2010_natneuro/krajbich2010_prep_all.csv";
const FILE = path.join(__dirname, "krajbich2010.csv");
if (!fs.existsSync(FILE)) execFileSync("curl", ["-sSfL", URL, "-o", FILE], { stdio: "inherit" });

const [head, ...rows] = fs.readFileSync(FILE, "utf8").trim().split("\n").map((l) => l.split(","));
const at = Object.fromEntries(["subject", "rt", "choice", "item_value_0", "item_value_1"].map((k) => [k, head.indexOf(k)]));
if (Object.values(at).includes(-1)) throw new Error("unexpected columns: " + head);
const people = {};
for (const r of rows) {
  const v = Object.fromEntries(Object.entries(at).map(([k, i]) => [k, +r[i]])), first = v.choice === 0;
  // win and lose are the person's own ratings of the snack taken and the snack left.
  (people[v.subject] ??= []).push({ rt: v.rt / 1000, win: first ? v.item_value_0 : v.item_value_1, lose: first ? v.item_value_1 : v.item_value_0 });
}
module.exports = Object.values(people);
