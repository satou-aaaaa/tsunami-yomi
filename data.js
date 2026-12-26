// 津波よみの問題を作る（ブラウザと node の両方で使う）。
// 中身は、気象庁の津波のページ（下の SRC）に書いてあることだけ（2026-11-17 に読んだ。要点は共有フォルダ games/tsunami-research.md）。
// 扱うのは「津波警報・注意報・予報の区分ととるべき行動」と「津波の高さ・伝わり方・津波情報の言葉」だけ。震度（震度よみ shindo-yomi）・
// 避難の判断（防災の判断 bousai-handan）とは重ねない。
// 1問は、予想される津波の高さを見てどの発表になるかを選ぶ（正解したら2段目「とるべき行動は？」）か、津波のしくみの問いに答える。
// 乱数 R は呼ぶ回数が毎回同じになるように使う（sort の比較の中では引かない）。同じ tag なら、どの端末でも同じ問題になる。
// KINDS・言い回し・まちがいの選び肢は、足すだけでも過去の日の問題が変わる（選ぶ範囲が変わるため）。公開したあとは変えず、変えるときは qa/run.mjs の PINS を作り直して PR に理由を書く。
(function (root) {
  "use strict";
  const LV = ["やさしい", "ふつう", "むずかしい"];
  const J = "https://www.jma.go.jp/jma/kishou/know/";

  // 出典（画面の「なぜ」に出す）
  const SRC = {
    joho: ["気象庁「津波警報・注意報、津波情報、津波予報について」", J + "jishin/joho/tsunamiinfo.html"],
    faq: ["気象庁「よくある質問集 津波について」", J + "faq/faq26.html"],
    gen: ["気象庁「津波発生と伝播のしくみ」", J + "jishin/tsunami/generation.html"],
  };

  // 発表の区分（予想される津波の最大波の高さ。高いところでの値。cm で持つ）
  const LEVELS = ["津波予報", "津波注意報", "津波警報", "大津波警報"];
  const stageOf = (cm) => (cm < 20 ? 0 : cm <= 100 ? 1 : cm <= 300 ? 2 : 3);
  const RANGE = ["0.2m未満", "0.2m以上1m以下", "1mをこえ3m以下", "3mをこえる"];
  const mOf = (cm) => `${cm / 100}m`;

  // 2段目「とるべき行動は？」の3つ（区分で決まる）
  const GROUPS = {
    nashi: { name: "特段の防災対応はいらない", sub: "被害の心配はない" },
    umi: { name: "海から上がって、海岸から離れる", sub: "海の中にいる人" },
    takadai: { name: "ただちに高台や避難ビルへ", sub: "沿岸部や川沿いにいる人" },
  };
  const GRP_OF = ["nashi", "umi", "takadai", "takadai"];
  const GRP_WHY = {
    nashi: "0.2m未満の海面変動なら、被害の心配はなく、特段の防災対応はいりません（津波予報）。",
    umi: "津波注意報では、海の中にいる人はただちに海から上がって、海岸から離れます。",
    takadai: "津波警報・大津波警報では、沿岸部や川沿いにいる人はただちに高台や避難ビルなど安全な場所へ避難します。",
  };

  // part:ri:begin（shared-workflows の template/parts/data/ri.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1));
  // part:ri:end
  // part:shuffle:begin（shared-workflows の template/parts/data/shuffle.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function shuffle(R, a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = ri(R, 0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  // part:shuffle:end
  // part:pickN:begin（shared-workflows の template/parts/data/pickN.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function pickN(R, a, n) { return shuffle(R, a).slice(0, n); }
  // part:pickN:end
  // 数の選び肢のまちがいを n 個選ぶ。正解より小さいまちがいの個数を、取れる範囲で等しい確率で決める（そうしないと、正解がいつも大きさの真ん中になり「真ん中を選べば当たる」）。数でない・上下が足りないときは今までどおり a の先頭から
  // 2027-01-02 より前の日の問題は、作ったときのまま（rankOn。QA の PINS が見張る）
  let rankOn = true;
  const numOf = (x) => { const m = String(x).replace(/(\d),(?=\d{3})/g, "$1").match(/-?\d+(?:\.\d+)?/g); return m && m.length === 1 ? parseFloat(m[0]) : NaN; };
  function pickByRank(R, ans, a, n) {
    const x = numOf(ans), v = a.map(numOf);
    if (rankOn && !isNaN(x) && a.length >= n && v.every((y) => !isNaN(y) && y !== x)) {
      const lo = a.filter((_, i) => v[i] < x), hi = a.filter((_, i) => v[i] > x);
      const min = Math.max(0, n - hi.length), max = Math.min(n, lo.length);
      if (min <= max) { const r = ri(R, min, max); return [...lo.slice(0, r), ...hi.slice(0, n - r)]; }
    }
    return a.slice(0, n);
  }
  const MEDIA = { yoho: "津波の発表", kotoba: "津波情報のことば", shikumi: "津波のしくみ" };

  // 区分の選び肢：やさしいは3つ、ふつう・むずかしいは4つ（4つしか無いので全部）。やさしいは答えのとなりを1つまでにする
  function distract(R, a, lv) {
    const all = LEVELS.map((_, i) => i).filter((i) => i !== a);
    if (lv === 0) { const far = all.filter((i) => Math.abs(i - a) >= 2), nb = all.filter((i) => Math.abs(i - a) === 1); return far.length >= 2 ? pickN(R, far, 2) : [...far, ...pickN(R, nb, 2 - far.length)]; }
    return pickN(R, all, 3);
  }
  const SIT = [
    (h) => `予想される津波の高さ（高いところ）${h}。`,
    (h) => `地震のあと、予想される津波の最大波の高さは${h}。`,
    (h) => `海岸で予想される津波の高さは、高いところで${h}。`,
    (h) => `沖で起きた地震。予想される津波の高さは${h}。`,
    (h) => `ある予報区の予想：津波の高さ${h}。`,
    (h) => `予想される津波の最大波は${h}。`,
    (h) => `ニュース速報：予想される津波の高さ${h}。`,
    (h) => `遠くの国の地震。予想される津波の高さは${h}。`,
    (h) => `高いところで${h}の津波が予想されます。`,
    (h) => `夜の地震。予想される津波の高さは${h}。`,
    (h) => `海水浴場のある予報区。予想される津波の高さ${h}。`,
    (h) => `港町の予報区。予想される津波の最大波の高さは${h}。`,
  ];
  function lvl(cm) {
    const a = stageOf(cm);
    return (R, lv) => {
      const si = ri(R, 0, SIT.length - 1), ds = distract(R, a, lv);
      const q = SIT[si](mOf(cm)) + "　発表されるのは？";
      return { type: "act", media: MEDIA.yoho, q, opts: shuffle(R, [a, ...ds]).map((i) => LEVELS[i]), ans: LEVELS[a], rev: false, v: `${si}:${ds.join(".")}` };
    };
  }
  const T = (lv, cm, look) => {
    const a = stageOf(cm);
    return { id: `c${cm}`, lv, a, ans: LEVELS[a], grp: GRP_OF[a], col: "yoho", name: `${mOf(cm)}：${LEVELS[a]}`, look, key: `${LEVELS[a]}は、予想される津波の高さが${RANGE[a]}のときです。`,
      why: `予想される津波の高さ${mOf(cm)}は${RANGE[a]}なので「${LEVELS[a]}」です。`, src: ["joho"], make: lvl(cm) };
  };
  // しくみの問題。ans：答え、ws：まちがいの選び肢の候補（やさしいは2つ、ほかは3つ使う）、sit：問いの言い方
  function fact(col, sit, ans, ws0, more = [], drop = [], cue = []) {
    return (R, lv) => {
      const ws = rankOn ? [...ws0.filter((w) => !drop.includes(w)), ...more, ...cue] : ws0, si = ri(R, 0, sit.length - 1), ds = pickByRank(R, ans, shuffle(R, ws), lv === 0 ? 2 : 3);
      return { type: "fact", media: MEDIA[col], q: sit[si], opts: shuffle(R, [ans, ...ds]), ans, rev: false, v: `${si}:${ds.map((d) => ws.indexOf(d)).join(".")}` };
    };
  }
  const F = (id, lv, col, src, name, look, key, why, sit, ans, ws, more, drop, cue) => ({ id, lv, a: -1, ans, grp: null, col, name, look, key, why, src: [src], make: fact(col, sit, ans, ws, more, drop, cue) });

  const KINDS = [
    // ---- やさしい ----
    T(0, 10, "0.2mに届いていません。"),
    T(0, 60, "0.2mと1mのあいだです。"),
    T(0, 800, "3mを大きくこえています。"),
    F("tokubetsu", 0, "kotoba", "joho", "大津波警報は特別警報", "いちばん重い区分です。", "大津波警報は「特別警報」に位置づけられています。",
      "大津波警報は、予想される津波の高さが高いところで3mをこえるときに出し、「特別警報」に位置づけられています。",
      ["大津波警報は、どんな位置づけの情報？", "気象庁は大津波警報を何に位置づけている？", "いちばん重い津波の発表「大津波警報」。位置づけは？"], "特別警報", ["注意報", "津波予報", "ただのお知らせ", "天気予報", "警報より下の情報"]),
    F("sanpun", 0, "kotoba", "joho", "地震から約3分を目標に発表", "とても早く出します。", "津波警報・注意報は、地震からおよそ3分（一部の地震は約2分）を目標に発表します。",
      "気象庁は、地震が起きてから約3分（日本の近くで、震源などがすぐ分かる一部の地震は約2分）を目標に、津波警報・注意報を発表します。",
      ["津波警報・注意報は、地震からどのくらいで発表するのが目標？", "地震のあと、津波警報を出す目標の時間は？", "気象庁が津波警報・注意報を出すまでの目標は？"], "約3分", ["約30分", "約1時間", "約3時間", "約1日", "約1週間"], ["約1分", "約10分", "約60分"], ["約1時間", "約3時間", "約1日", "約1週間"]),
    F("hayasa", 0, "shikumi", "gen", "沖の津波はジェット機なみに速い", "海が深いほど速く伝わります。", "津波は海が深いほど速く、沖合いではジェット機に匹敵する速さで伝わります。",
      "津波は海が深いほど速く伝わり、沖合いではジェット機に匹敵する速さです。浅くなると遅くなりますが、人が走って逃げ切れる速さではありません。",
      ["海の深い沖合いで、津波が伝わる速さは？", "沖合いの津波の速さにいちばん近いのは？", "深い海を伝わる津波の速さは？"], "ジェット機に匹敵する速さ", ["人がふつうに歩くくらいの速さ", "自転車でこぐくらいの速さ", "カメが歩くくらいの速さ", "沖ではほとんど止まっている", "人が走って逃げ切れる速さ"]),
    // ---- ふつう ----
    T(1, 5, "0.2mに届いていません。"),
    T(1, 150, "1mをこえ、3mまでです。"),
    T(1, 250, "3mには届いていません。"),
    T(1, 500, "3mをこえています。"),
    T(1, 1500, "10mもこえています。"),
    F("chou10", 1, "kotoba", "joho", "いちばん大きい数値は「10m超」", "10mより上は1つにまとめます。", "大津波警報の数値は「10m超」「10m」「5m」の3つで、いちばん大きいのは「10m超」です。",
      "数値で発表するときの区分は、大津波警報が「10m超」「10m」「5m」、津波警報が「3m」、津波注意報が「1m」です。",
      ["大津波警報の数値の発表で、いちばん大きいのは？", "津波の高さを数値で発表するとき、いちばん上の区分は？", "予想される津波の高さの発表。10mより高いときは何と出る？"], "10m超", ["3m", "1m", "20m", "50m", "100m"], ["5m"]),
    F("kyodai", 1, "kotoba", "joho", "巨大地震の大津波警報は「巨大」", "高さをすぐ数値で言えないときです。", "巨大地震のとき、大津波警報は数値でなく「巨大」と発表します。",
      "巨大地震のときは、最初は高さを数値で言わず、大津波警報は「巨大」、津波警報は「高い」と発表します（津波注意報は言葉を付けません）。",
      ["巨大地震のとき、大津波警報の高さは何という言葉で発表する？", "数値ではなく言葉で出す大津波警報。何と言う？", "巨大地震の直後の大津波警報。高さの表し方は？"], "巨大", ["高い", "強い", "猛烈", "注意", "非常に高い"]),
    F("takai", 1, "kotoba", "joho", "巨大地震の津波警報は「高い」", "大津波警報の「巨大」の1つ下です。", "巨大地震のとき、津波警報は数値でなく「高い」と発表します。",
      "巨大地震のときは、最初は高さを数値で言わず、大津波警報は「巨大」、津波警報は「高い」と発表します。",
      ["巨大地震のとき、津波警報の高さは何という言葉で発表する？", "数値ではなく言葉で出す津波警報。何と言う？", "巨大地震の直後の津波警報。高さの表し方は？"], "高い", ["巨大", "低い", "強い", "猛烈", "注意"]),
    F("dai1", 1, "shikumi", "gen", "最初の波がいちばん大きいとは限らない", "津波は何回もくり返し来ます。", "津波は最初の波がいちばん大きいとは限らず、あとから来る波のほうが高いこともあります。",
      "津波はくり返し来ます。最初の波がいちばん大きいとは限らず、あとで来る津波のほうが高くなることもあります。",
      ["津波の最初の波と、あとから来る波。正しいのは？", "第一波が来たあと、正しい考え方は？", "津波の波の大きさについて正しいのは？"], "あとから来る波のほうが高いこともある", ["最初の波がいつもいちばん大きい", "津波の波は1回だけ来て、それで終わる", "最初の波が来て引いたら、もう安全", "あとから来る波はいつも最初より小さい", "2つ目の波が来たら、必ずそれで終わる"]),
    F("hikinami", 1, "shikumi", "gen", "引き波で始まるとは限らない", "潮が引かずに来た例もあります。", "津波は、潮が引く「引き波」から始まるとは限りません。",
      "津波は引き波で始まるとは限りません。潮が引かずに大きな波が押し寄せた例もあります。",
      ["津波は、いつも潮が引いてから来る？", "「津波の前には必ず潮が引く」。正しい？", "津波の始まり方について正しいのは？"], "引き波で始まるとは限らない", ["必ず潮が引いてから来る", "潮が引かなければ津波は来ない", "潮が引いたら安全", "引き波は起きない", "必ず満潮のときに来る"], [], [],
      // 2027-01-02 から、まちがいにも「とは限らない」を入れる（正解の「引き波で始まるとは限らない」だけが言い回しで当たらないように。rankOn と同じ日から）
      ["引き波で始まらなければ、津波が来るとは限らない", "潮が引くとは限らないが、潮が満ちるときは津波ではない", "満潮のときだけ来るとは限らないが、干潮のときは来ない", "最初に潮が引くとは限らないが、引かなければ津波は小さい", "潮が引いたときだけ来るとは限らないが、引かなければ高台に行かなくてよい"]),
    // ---- むずかしい ----
    T(2, 20, "0.2mちょうどは、0.2m「以上」に入ります。"),
    T(2, 100, "1mちょうどは、1m「以下」に入ります。"),
    T(2, 300, "3mちょうどは、3m「以下」に入ります。"),
    T(2, 15, "0.2mに少し足りません。"),
    T(2, 110, "1mを少しこえています。"),
    T(2, 310, "3mを少しこえています。"),
    F("kaigan", 2, "kotoba", "faq", "予想される高さは海岸線での値", "陸をかけ上がる高さとはちがいます。", "津波情報で発表する「予想される津波の高さ」は、海岸線での値です。",
      "気象庁が発表する「予想される津波の高さ」は海岸線での値です。場所によっては予想より高い津波が来ることがあります。",
      ["津波情報の「予想される津波の高さ」は、どこでの値？", "気象庁が発表する津波の高さは、どの場所の高さ？", "予想される津波の高さ。どこで測った値？"], "海岸線", ["沖合い100km", "川の上流", "山の上", "海の底", "陸をかけ上がったいちばん高い所"]),
    F("sojo", 2, "kotoba", "faq", "陸をかけ上がった高さは遡上高", "海岸での高さとは別の言葉です。", "海岸から内陸へ津波がかけ上がった高さを「遡上高」と言います。",
      "海岸から内陸へ津波がかけ上がった高さを「遡上高（そじょうこう）」と言います。津波のあとから推定する高さは「痕跡高」と呼びます。",
      ["海岸から内陸へ津波がかけ上がった高さを何と言う？", "津波が陸の斜面をのぼった高さの名前は？", "陸にかけ上がった津波の高さを表す言葉は？"], "遡上高", ["震度", "潮位", "海抜", "マグニチュード", "波浪"]),
    F("heijo", 2, "shikumi", "faq", "津波の高さは平常潮位から", "そのときの、ふだんの海面が基準です。", "津波の高さは、津波がない場合の潮位（平常潮位）から上がった高さです。",
      "「津波の高さ」は、津波がない場合の潮位（平常潮位）から、津波で海面が上がった高さの差です。",
      ["「津波の高さ」は、何からの高さ？", "津波の高さを測るときの基準は？", "気象庁の言う津波の高さ。どこから上がった分？"], "津波がないときの潮位（平常潮位）", ["その場所の海の底（海底）", "近くの陸の地面の高さ", "海岸にある堤防のいちばん上", "いちばん低い干潮の潮位", "波のいちばん低い所（波の谷）"]),
    F("mokuzo", 2, "shikumi", "faq", "浸水2mで木造家屋は全面破壊", "1m程度でも部分的に壊れます。", "木造家屋は、浸水1m程度から部分的に壊れ、2mで全面破壊に至るとされます（目安）。",
      "目安として、木造家屋は浸水1m程度から部分的に壊れはじめ、2mで全面破壊に至るとされています。",
      ["木造家屋が全面破壊に至るとされる浸水の目安は？", "津波の浸水。木造の家が全部こわれる目安は？", "木造家屋の全面破壊。浸水の深さの目安は？"], "2m", ["10cm", "0.2m", "20m", "30m", "50m"], ["0.5m", "1m"], ["10cm"]),
    F("yohoku", 2, "kotoba", "joho", "津波予報区は66", "日本の海岸を分けた区域です。", "津波警報・注意報を出す津波予報区は、全国で66に分かれています。",
      "津波警報・注意報は、日本の沿岸を66に分けた津波予報区ごとに発表します。",
      ["津波警報・注意報を出す「津波予報区」はいくつ？", "日本の沿岸を分けた津波予報区の数は？", "津波予報区は全国でいくつに分かれている？"], "66", ["6", "10", "47", "100", "200"], ["300"]),
    F("kansoku", 2, "kotoba", "joho", "低い観測値は「観測中」", "数値を出すと安心してしまうのを防ぎます。", "大津波警報中に観測した高さが1m以下などのときは、数値でなく「観測中」と発表します。",
      "大津波警報中に1m以下、津波警報中に0.2m未満の津波を観測したときは、まだ高くなるかもしれないので数値でなく「観測中」と発表します。",
      ["大津波警報中、観測した津波が1m以下。津波情報ではどう表す？", "津波警報中に0.2m未満の津波を観測。どう発表する？", "警報中なのに観測した津波がまだ低い。津波情報の表し方は？"], "観測中", ["微弱", "欠測", "津波の心配なし", "解除", "10m超"]),
    F("tochaku", 2, "kotoba", "joho", "到達予想時刻は予報区でいちばん早い所", "同じ予報区でも、1時間以上遅れる所があります。", "第一波の到達予想時刻は、その予報区でいちばん早く津波が来る時刻です。",
      "第一波の到達予想時刻は、予報区の中でいちばん早く津波が来る時刻です。同じ予報区でも、数十分、場合によっては1時間以上遅れて来る所があります。",
      ["津波情報の「第一波の到達予想時刻」は、予報区のどこの時刻？", "予報区の到達予想時刻。どの場所の時刻？", "第一波の到達予想時刻の意味は？"], "予報区でいちばん早く来る所の時刻", ["予報区でいちばん遅く来る所の時刻", "予報区のすべての所の平均の時刻", "その県の県庁所在地に来る時刻", "東京の海岸に津波が来る時刻", "その日に海が満潮になる時刻"]),
    F("kaimen", 2, "kotoba", "joho", "注意報解除後も海面変動に留意", "解除のあとも、しばらく海は動きます。", "津波注意報の解除後も海面変動が続くときは、海に入っての作業や釣り、海水浴に十分な留意が必要と発表します。",
      "津波注意報を解除したあとも海面変動が続くときは、津波予報で「海に入っての作業や釣り、海水浴などに際しては十分な留意が必要」と発表します。",
      ["津波注意報の解除後も海面変動が続く。津波予報の内容は？", "注意報が解除されたが、まだ海面が動いている。発表されるのは？", "津波注意報の解除のあと、海で遊ぶときは？"], "海に入る作業・釣り・海水浴は十分に留意", ["もう何も気にせず海に入ってよい", "ただちに海岸から高台へ避難する", "すぐに大津波警報に切りかわる", "津波の心配はまったくなくなった", "特段の対応は何もいらない"]),
  ];
  const BY = Object.fromEntries(KINDS.map((k) => [k.id, k]));
  const kindsOf = (lv) => KINDS.filter((k) => k.lv === lv).map((k) => k.id);

  // part:seedOf:begin（shared-workflows の template/parts/data/seedOf.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function seedOf(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  // part:seedOf:end
  // part:rng:begin（shared-workflows の template/parts/data/rng.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // part:rng:end

  // 1問を作る。tag は「種類|種」（例 "c10|2026-11-18:d0"）。同じ tag ならいつも同じ問題
  function make(tag) {
    const [kind] = String(tag).split("|"), k = BY[kind];
    if (!k) return null;
    const dt = String(tag).match(/\d{4}-\d{2}-\d{2}/);
    rankOn = !dt || dt[0] >= "2027-01-02";
    const p = k.make(rng(seedOf(tag)), k.lv);
    return { tag, kind, lv: k.lv, name: k.name, look: k.look, key: k.key, why: k.why, grp: k.grp, gwhy: k.grp ? GRP_WHY[k.grp] : "", src: k.src.map((s) => SRC[s]), ...p };
  }
  const keyOf = (P) => `${P.kind}:${P.q}:${P.opts.slice().sort().join("/")}`;

  // part:hardPick:begin（shared-workflows の template/parts/data/hardPick.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function hardPick(date, pool, extra, n) { const ord = (a) => a.slice().sort((x, y) => seedOf("hard-order:" + x) - seedOf("hard-order:" + y)), p = ord(pool), e = ord(extra || []); while (p.length < 2 * n && e.length) p.push(e.shift()); const s = (Math.floor(Date.parse(date) / 864e5) * n) % p.length; return Array.from({ length: Math.min(n, p.length) }, (_, i) => p[(s + i) % p.length]); }
  // part:hardPick:end
  // 2026-12-24 から上級の種類は前の日と重ならないよう回して選ぶ（上級が前の日と同じ種類 63%。5種類から3つをでたらめに選ぶと6割重なる）。
  // 足りない種類は「ふつう」から足す。今日のむずかしい1問は上級の3種類のほかから選ぶ。過去の日の問題は変えない
  const HARD_ROT_FROM = "2026-12-24";
  const hardWin = (date) => hardPick(date, kindsOf(2), kindsOf(1), 3);
  function dailyTags(date) {
    const R = rng(seedOf("day:" + date)), e = pickN(R, kindsOf(0), 2), n = pickN(R, kindsOf(1), 2), h = pickN(R, date >= HARD_ROT_FROM ? kindsOf(2).filter((x) => !hardWin(date).includes(x)) : kindsOf(2), 1);
    return [...e, ...n, ...h].map((id, i) => `${id}|${date}:d${i}`);
  }
  function hardTags(date) {
    if (date >= HARD_ROT_FROM) return hardWin(date).map((id, i) => `${id}|${date}:h${i}`);
    const dh = dailyTags(date)[4].split("|")[0], R = rng(seedOf("hard:" + date)), h = pickN(R, kindsOf(2).filter((x) => x !== dh), 3);
    return h.map((id, i) => `${id}|${date}:h${i}`);
  }

  const TNY = { KINDS, BY, GROUPS, GRP_OF, GRP_WHY, LV, SRC, LEVELS, RANGE, ORGS: LEVELS, MEDIA, stageOf, mOf, kindsOf, seedOf, rng, make, keyOf, dailyTags, hardTags, pickN };
  if (typeof module !== "undefined" && module.exports) module.exports = TNY; else root.TNY = TNY;
})(typeof self !== "undefined" ? self : this);
