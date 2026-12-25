// Works out what someone wants from which option they tap and how long it takes.
//
// Model: a choice between i and j is a drift-diffusion race. Evidence builds at
// speed u[i]-u[j] until it reaches a boundary, so a big difference in liking
// gives a fast tap and a near tie gives a slow one. Beliefs about the person
// are a cloud of particles, each a full guess (liking of every option, caution,
// tapping time), reweighted after every tap.
const Engine = (() => {
  // log density of the first passage time of a driftless race, by tau = t/a^2
  const LO = Math.log(.004), HI = Math.log(12), M = 600, table = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const t = Math.exp(LO + (HI - LO) * i / M);
    let s = 0;
    if (t < .3) for (let k = -4; k <= 4; k++) s += (.5 + 2 * k) * Math.exp(-((.5 + 2 * k) ** 2) / (2 * t)) / Math.sqrt(2 * Math.PI * t ** 3);
    else for (let k = 1; k < 30; k++) s += Math.PI * k * Math.exp(-(k * k * Math.PI ** 2 * t) / 2) * Math.sin(k * Math.PI / 2);
    table[i] = Math.log(Math.max(s, 1e-300));
  }
  const logG = (t) => { const x = (Math.log(t) - LO) / (HI - LO) * M; if (x <= 0) return -80; if (x >= M) return table[M] - (t - 12) * Math.PI ** 2 / 2; const i = x | 0; return table[i] + (table[i + 1] - table[i]) * (x - i); };
  const LAPSE = .06, SPAN = 8;

  // v: advantage of the option that was tapped. rt in seconds, or null to use the choice alone.
  function loglik(v, a, t0, rt) {
    if (rt === null) return Math.log((1 - LAPSE) / (1 + Math.exp(-v * a)) + LAPSE / 2);
    const t = rt - t0;
    const f = t > .001 ? Math.exp(v * a / 2 - v * v * t / 2 - 2 * Math.log(a) + logG(t / (a * a))) : 0;
    return Math.log((1 - LAPSE) * f + LAPSE / 2 / SPAN);
  }

  function make(n, { random = Math.random, count = 1500, prior, useTime = true, slow = 4, trust = .7 } = {}) {
    const P = prior || { a: [Math.log(2.3), .3], t0: [Math.log(.65), .35], s: [Math.log(.6), .55] };
    const D = n + 3; // options, then log a, log t0, log scale
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    let X = Array.from({ length: count }, () => { const x = new Float64Array(D); for (let i = 0; i < n; i++) x[i] = gauss(); [P.a, P.t0, P.s].forEach(([m, sd], k) => x[n + k] = m + sd * gauss()); return x; });
    let W = new Float64Array(count).fill(1 / count);
    const past = [];
    const one = (x, d) => { const s = Math.exp(x[n + 2]), v = s * (x[d.win] - x[d.lose]), a = Math.exp(x[n]), c = trust < 1 || d.rt === null ? loglik(v, a, 0, null) : 0; if (d.rt === null) return c; const f = loglik(v, a, Math.exp(x[n + 1]), d.rt); return trust < 1 ? c + trust * (f - c) : f; };
    const prior0 = (x) => { let l = 0; for (let i = 0; i < n; i++) l -= x[i] * x[i] / 2; [P.a, P.t0, P.s].forEach(([m, sd], k) => l -= ((x[n + k] - m) / sd) ** 2 / 2); return l; };
    const post = (x) => { let l = prior0(x); for (const d of past) l += one(x, d); return l; };

    function refresh() {
      let c = 0, j = 0; const u = random() / count, Y = [], cum = W.reduce((o, w) => (o.push((c += w)), o), []);
      for (let i = 0; i < count; i++) { while (j < count - 1 && cum[j] < u + i / count) j++; Y.push(X[j].slice()); }
      X = Y; W.fill(1 / count);
      // Shake the copies apart with moves that respect everything seen so far.
      const was = X.map(post);
      for (let round = 0; round < 3; round++) {
        const sd = new Float64Array(D);
        for (let k = 0; k < D; k++) { let m = 0, q = 0; for (const x of X) { m += x[k]; q += x[k] * x[k]; } m /= count; sd[k] = Math.sqrt(Math.max(q / count - m * m, 1e-6)); }
        for (let i = 0; i < count; i++) {
          const x = X[i], y = x.slice(), step = round === 1 ? .25 : .6;
          for (let k = 0; k < D; k++) if (random() < .6) y[k] += step * sd[k] * gauss();
          const q = post(y); if (Math.log(random()) < q - was[i]) { X[i] = y; was[i] = q; }
        }
      }
    }
    function tap(win, lose, seconds) {
      // Past a few seconds people were reading or distracted: trust only the choice.
      const d = { win, lose, rt: useTime && seconds !== null && seconds < slow ? Math.max(seconds, .15) : null, seconds };
      past.push(d);
      let top = -Infinity; const L = X.map((x, i) => { const l = Math.log(W[i] || 1e-300) + one(x, d); if (l > top) top = l; return l; });
      let sum = 0; for (let i = 0; i < count; i++) sum += W[i] = Math.exp(L[i] - top);
      let ess = 0; for (let i = 0; i < count; i++) { W[i] /= sum; ess += W[i] * W[i]; }
      if (1 / ess < count * .5) refresh();
    }
    const best = (x) => { let b = 0; for (let i = 1; i < n; i++) if (x[i] > x[b]) b = i; return b; };
    const draw = () => { let r = random(), i = 0; while (i < count - 1 && (r -= W[i]) > 0) i++; return X[i]; };
    function odds() { const p = new Array(n).fill(0); X.forEach((x, i) => p[best(x)] += W[i]); return p; }
    function liking() { const m = new Array(n).fill(0); X.forEach((x, i) => { for (let k = 0; k < n; k++) m[k] += W[i] * x[k]; }); return m; }
    // Next pair: two different guesses at the favourite face each other.
    function next() {
      const seen = new Array(n).fill(0); past.forEach((d) => { seen[d.win]++; seen[d.lose]++; });
      const last = past[past.length - 1], same = (i, j) => last && n > 2 && (i === last.win && j === last.lose || i === last.lose && j === last.win);
      const fresh = seen.map((c, i) => [c, random(), i]).filter((x) => !x[0]).sort((a, b) => a[1] - b[1]).map((x) => x[2]);
      let i, j;
      if (fresh.length) { i = fresh[0]; const rest = fresh.slice(1); j = rest.length ? rest[0] : [...Array(n).keys()].filter((k) => k !== i).sort((a, b) => seen[a] - seen[b] || random() - .5)[0]; }
      else {
        for (let k = 0; k < 60; k++) { i = best(draw()); j = best(draw()); if (i !== j && !same(i, j)) break; }
        if (i === j || same(i, j)) { const o = odds().map((p, k) => [p + random() * 1e-6, k]).sort((a, b) => b[0] - a[0]).map((x) => x[1]); i = o[0]; j = o.find((k) => k !== i && !same(i, k)) ?? o[1]; }
      }
      return random() < .5 ? [i, j] : [j, i];
    }
    const beats = (i, j) => X.reduce((s, x, k) => s + (x[i] > x[j] ? W[k] : 0), 0);
    return { tap, next, odds, liking, beats, past, params: () => [n, n + 1, n + 2].map((k) => X.reduce((s, x, i) => s + W[i] * x[k], 0)).map(Math.exp) };
  }
  return { make, loglik };
})();
if (typeof module === "object") module.exports = Engine;

const L = {
en: { name: "English", h1: "Can't decide? Your fingers already know.", sub: "Two options, one quick tap, a few times over. How long you hesitate gives you away.", q: "What are you deciding?", opt: "Add an option", ex: "This is an example. Change anything.", start: "Start", yesno: "Yes or no", clear: "Clear", people: "How many people?", two: "Add at least two options.", guess: "Before we start: which one do you expect to win?", skip: "I don't know", warm: "Warm up. Tap the bigger sun, fast.", how: "Now tap the one you want. Don't think.", go: "Go", slow: "Either one. Just tap.", coin: "The coin says", feel: "How does that feel?", yes: "Good!", no: "Oh no", clearR: "This is what you want", lean: "You are leaning this way", tie: "Nearly a tie with {x}. You would be fine with either.", sure: "How sure? About {n} in 10.", slowest: "You hesitated longest between {x} and {y}: {s} seconds.", right: "Just as you expected.", wrong: "You expected {x}. Your fingers disagreed.", see: "Now that you see it, you feel…", rel: "Relieved", dis: "Disappointed", relM: "Then it's settled. Go.", disM: "That feeling is an answer too. Maybe it is {x} after all.", again: "Play again", fresh: "New question", save: "Save as picture", hist: "Earlier choices", glad: "Were you glad?", y: "Yes", n: "No", rec: "You were glad about {a} of {b}.", pass: "Hand the phone to person {n}", ready: "I'm ready", group: "The fairest pick for all of you", person: "Person {n}", wants: "How much you want each one", note: "This shows what you want, not what is wise. Sleep on the big ones.", why: "Why hesitation tells the truth", whyT: "39 people in a lab chose between snacks they had rated. The closer two snacks were, the longer they took.", same: "Equally liked", far: "Clearly better", sec: "seconds", acc: "The fastest third of their choices matched their own ratings {a}% of the time. The slowest third: {b}%.", src: "Data: Krajbich, Armel and Rangel, 2010", priv: "Nothing you type leaves this device.", safe: "This is too important for a game", safeT: "If part of you is thinking about dying or hurting yourself, please talk to someone now: a person you trust, or a free helpline in your country. You can find one at", safeE: "If you are in danger right now, call your local emergency number.", back: "Back", photo: "Add a photo", rm: "Remove", snd: "Sound", lang: "Language", mean: ["Where there is a will there is a way", "Too much cleverness drives out wisdom", "Hold two things and one slips away", "Waiting and waiting hurts the stomach"], exQ: "What shall we eat tonight?", exO: ["Fried rice", "Pasta", "Grilled fish", "Soup and bread"] },
sw: { name: "Kiswahili", h1: "Umeshindwa kuamua? Vidole vyako vinajua.", sub: "Chaguo mbili, gusa moja haraka, mara chache. Ukisitasita, unajifichua.", q: "Unaamua nini?", opt: "Ongeza chaguo", ex: "Huu ni mfano. Badilisha chochote.", start: "Anza", yesno: "Ndiyo au hapana", clear: "Futa", people: "Mko wangapi?", two: "Weka angalau chaguo mbili.", guess: "Kabla ya kuanza: unadhani ipi itashinda?", skip: "Sijui", warm: "Pasha vidole moto. Gusa jua kubwa, haraka.", how: "Sasa gusa unachotaka. Usifikirie.", go: "Twende", slow: "Yoyote. Gusa tu.", coin: "Sarafu inasema", feel: "Unajisikiaje?", yes: "Safi!", no: "Ah, hapana", clearR: "Hiki ndicho unachotaka", lean: "Unaelekea huku", tie: "Karibu sare na {x}. Yoyote itakufaa.", sure: "Uhakika? Kama {n} kati ya 10.", slowest: "Ulisitasita zaidi kati ya {x} na {y}: sekunde {s}.", right: "Kama ulivyotarajia.", wrong: "Ulitarajia {x}. Vidole vyako vimekataa.", see: "Ukiiona sasa, unahisi…", rel: "Nafuu", dis: "Kuvunjika moyo", relM: "Basi imeamuliwa. Nenda nayo.", disM: "Hisia hiyo nayo ni jibu. Huenda ni {x} kweli.", again: "Cheza tena", fresh: "Swali jipya", save: "Hifadhi picha", hist: "Maamuzi ya awali", glad: "Ulifurahia?", y: "Ndiyo", n: "Hapana", rec: "Umefurahia mara {a} kati ya {b}.", pass: "Mpe mtu wa {n} simu", ready: "Niko tayari", group: "Chaguo la haki kwenu nyote", person: "Mtu wa {n}", wants: "Unavyotaka kila moja", note: "Hii inaonyesha unachotaka, si kilicho cha busara. Kwa mambo makubwa, lala uyafikirie.", why: "Kwa nini kusitasita husema ukweli", whyT: "Watu 39 kwenye maabara walichagua vitafunio walivyokuwa wamevipa alama. Kadiri viwili vilivyokaribiana, ndivyo walivyochukua muda zaidi.", same: "Vinapendwa sawa", far: "Kimoja ni bora wazi", sec: "sekunde", acc: "Theluthi ya chaguo zao za haraka zaidi zililingana na alama zao asilimia {a} ya mara. Theluthi ya polepole zaidi: asilimia {b}.", src: "Data: Krajbich, Armel na Rangel, 2010", priv: "Hakuna unachoandika kinachotoka kwenye kifaa hiki.", safe: "Hili ni zito mno kwa mchezo", safeT: "Kama sehemu yako inafikiria kufa au kujiumiza, tafadhali zungumza na mtu sasa: mtu unayemwamini, au laini ya msaada ya bure nchini mwako. Utaipata kwenye", safeE: "Kama uko hatarini sasa hivi, piga nambari ya dharura ya eneo lako.", back: "Rudi", photo: "Weka picha", rm: "Ondoa", snd: "Sauti", lang: "Lugha", mean: null, exQ: "Tule nini leo usiku?", exO: ["Pilau", "Ugali na samaki", "Chapati na maharagwe", "Viazi karai"] },
fr: { name: "Français", h1: "Tu hésites ? Tes doigts savent déjà.", sub: "Deux options, un geste rapide, plusieurs fois. Ton temps d'hésitation te trahit.", q: "Que dois-tu décider ?", opt: "Ajouter une option", ex: "C'est un exemple. Change ce que tu veux.", start: "Commencer", yesno: "Oui ou non", clear: "Effacer", people: "Combien de personnes ?", two: "Ajoute au moins deux options.", guess: "Avant de commencer : laquelle va gagner, à ton avis ?", skip: "Je ne sais pas", warm: "Échauffement. Touche vite le plus grand soleil.", how: "Maintenant, touche ce que tu veux. Sans réfléchir.", go: "C'est parti", slow: "L'une ou l'autre. Touche.", coin: "La pièce dit", feel: "Ça te fait quoi ?", yes: "Super !", no: "Oh non", clearR: "Voilà ce que tu veux", lean: "Tu penches de ce côté", tie: "Presque à égalité avec {x}. Les deux t'iraient.", sure: "Certitude ? Environ {n} sur 10.", slowest: "Ta plus longue hésitation : {x} ou {y}, {s} secondes.", right: "Exactement ce que tu pensais.", wrong: "Tu attendais {x}. Tes doigts ne sont pas d'accord.", see: "Maintenant que tu le vois, tu te sens…", rel: "Soulagé·e", dis: "Déçu·e", relM: "Alors c'est réglé. Vas-y.", disM: "Cette sensation est aussi une réponse. C'est peut-être {x}, finalement.", again: "Rejouer", fresh: "Nouvelle question", save: "Enregistrer l'image", hist: "Choix précédents", glad: "Tu as bien fait ?", y: "Oui", n: "Non", rec: "Content·e {a} fois sur {b}.", pass: "Passe le téléphone à la personne {n}", ready: "Je suis prêt·e", group: "Le choix le plus juste pour vous tous", person: "Personne {n}", wants: "À quel point tu veux chacune", note: "Ceci montre ce que tu veux, pas ce qui est sage. Pour les grandes décisions, laisse passer une nuit.", why: "Pourquoi l'hésitation dit vrai", whyT: "En laboratoire, 39 personnes ont choisi entre des en-cas qu'elles avaient notés. Plus les deux se valaient, plus elles mettaient de temps.", same: "Aimés autant", far: "Nettement mieux", sec: "secondes", acc: "Le tiers le plus rapide de leurs choix suivait leurs propres notes {a} % du temps. Le tiers le plus lent : {b} %.", src: "Données : Krajbich, Armel et Rangel, 2010", priv: "Rien de ce que tu écris ne quitte cet appareil.", safe: "C'est trop important pour un jeu", safeT: "Si une part de toi pense à mourir ou à se faire du mal, parle à quelqu'un maintenant : une personne de confiance, ou une ligne d'écoute gratuite de ton pays. Tu en trouveras une sur", safeE: "Si tu es en danger maintenant, appelle le numéro d'urgence local.", back: "Retour", photo: "Ajouter une photo", rm: "Retirer", snd: "Son", lang: "Langue", mean: ["Quand on veut, on peut", "Trop d'intelligence chasse la sagesse", "Qui tient deux choses en laisse échapper une", "À force d'attendre, on a mal au ventre"], exQ: "On mange quoi ce soir ?", exO: ["Riz sauté", "Pâtes", "Poisson grillé", "Soupe et pain"] },
es: { name: "Español", h1: "¿No te decides? Tus dedos ya lo saben.", sub: "Dos opciones, un toque rápido, varias veces. Lo que tardas en dudar te delata.", q: "¿Qué tienes que decidir?", opt: "Añadir una opción", ex: "Es un ejemplo. Cambia lo que quieras.", start: "Empezar", yesno: "Sí o no", clear: "Borrar", people: "¿Cuántas personas?", two: "Añade al menos dos opciones.", guess: "Antes de empezar: ¿cuál crees que ganará?", skip: "No lo sé", warm: "Calentamiento. Toca rápido el sol más grande.", how: "Ahora toca lo que quieres. Sin pensar.", go: "Vamos", slow: "Cualquiera. Solo toca.", coin: "La moneda dice", feel: "¿Qué sientes?", yes: "¡Bien!", no: "Ay, no", clearR: "Esto es lo que quieres", lean: "Te inclinas por esto", tie: "Casi un empate con {x}. Cualquiera te vendría bien.", sure: "¿Seguridad? Unas {n} de cada 10.", slowest: "Donde más dudaste: {x} o {y}, {s} segundos.", right: "Justo lo que esperabas.", wrong: "Esperabas {x}. Tus dedos no están de acuerdo.", see: "Ahora que lo ves, sientes…", rel: "Alivio", dis: "Decepción", relM: "Entonces está decidido. Adelante.", disM: "Esa sensación también es una respuesta. Quizá sea {x}, al final.", again: "Jugar otra vez", fresh: "Nueva pregunta", save: "Guardar imagen", hist: "Decisiones anteriores", glad: "¿Te alegras?", y: "Sí", n: "No", rec: "Contento {a} de {b} veces.", pass: "Pasa el teléfono a la persona {n}", ready: "Ya estoy", group: "La opción más justa para todos", person: "Persona {n}", wants: "Cuánto quieres cada una", note: "Esto muestra lo que quieres, no lo que conviene. Las decisiones grandes, consúltalas con la almohada.", why: "Por qué la duda dice la verdad", whyT: "En un laboratorio, 39 personas eligieron entre aperitivos que habían puntuado. Cuanto más parecidos eran, más tardaban.", same: "Gustan igual", far: "Claramente mejor", sec: "segundos", acc: "El tercio más rápido de sus elecciones coincidía con sus propias notas el {a} % de las veces. El tercio más lento: {b} %.", src: "Datos: Krajbich, Armel y Rangel, 2010", priv: "Nada de lo que escribes sale de este dispositivo.", safe: "Esto es demasiado importante para un juego", safeT: "Si una parte de ti piensa en morir o en hacerse daño, habla con alguien ahora: una persona de confianza o una línea de ayuda gratuita de tu país. Puedes encontrarla en", safeE: "Si estás en peligro ahora mismo, llama al número de emergencias local.", back: "Volver", photo: "Añadir foto", rm: "Quitar", snd: "Sonido", lang: "Idioma", mean: ["Querer es poder", "Demasiado ingenio ahuyenta la sabiduría", "Quien agarra dos cosas pierde una", "Esperar y esperar hace doler la barriga"], exQ: "¿Qué cenamos hoy?", exO: ["Arroz frito", "Pasta", "Pescado a la plancha", "Sopa y pan"] },
pt: { name: "Português", h1: "Em dúvida? Seus dedos já sabem.", sub: "Duas opções, um toque rápido, algumas vezes. O tempo que você hesita entrega você.", q: "O que você precisa decidir?", opt: "Adicionar opção", ex: "É um exemplo. Mude o que quiser.", start: "Começar", yesno: "Sim ou não", clear: "Limpar", people: "Quantas pessoas?", two: "Adicione pelo menos duas opções.", guess: "Antes de começar: qual você acha que vai ganhar?", skip: "Não sei", warm: "Aquecimento. Toque rápido no sol maior.", how: "Agora toque no que você quer. Sem pensar.", go: "Vamos", slow: "Qualquer um. É só tocar.", coin: "A moeda diz", feel: "O que você sente?", yes: "Boa!", no: "Ah, não", clearR: "É isto que você quer", lean: "Você está indo para este lado", tie: "Quase um empate com {x}. Qualquer um serve.", sure: "Certeza? Umas {n} em 10.", slowest: "Sua maior hesitação: {x} ou {y}, {s} segundos.", right: "Exatamente o que você esperava.", wrong: "Você esperava {x}. Seus dedos discordaram.", see: "Agora que você vê, você sente…", rel: "Alívio", dis: "Decepção", relM: "Então está decidido. Vá em frente.", disM: "Essa sensação também é uma resposta. Talvez seja {x}, afinal.", again: "Jogar de novo", fresh: "Nova pergunta", save: "Salvar imagem", hist: "Escolhas anteriores", glad: "Você gostou?", y: "Sim", n: "Não", rec: "Gostou {a} de {b} vezes.", pass: "Passe o celular para a pessoa {n}", ready: "Pode vir", group: "A escolha mais justa para todos", person: "Pessoa {n}", wants: "Quanto você quer cada uma", note: "Isto mostra o que você quer, não o que é sensato. Decisões grandes merecem uma noite de sono.", why: "Por que a hesitação diz a verdade", whyT: "Num laboratório, 39 pessoas escolheram entre petiscos aos quais tinham dado nota. Quanto mais parecidos, mais elas demoravam.", same: "Gostam igual", far: "Claramente melhor", sec: "segundos", acc: "O terço mais rápido das escolhas batia com as próprias notas {a}% das vezes. O terço mais lento: {b}%.", src: "Dados: Krajbich, Armel e Rangel, 2010", priv: "Nada do que você escreve sai deste aparelho.", safe: "Isto é importante demais para um jogo", safeT: "Se uma parte de você pensa em morrer ou em se machucar, fale com alguém agora: uma pessoa de confiança ou uma linha de apoio gratuita do seu país. Você encontra uma em", safeE: "Se você está em perigo agora, ligue para a emergência local.", back: "Voltar", photo: "Adicionar foto", rm: "Remover", snd: "Som", lang: "Idioma", mean: ["Querer é poder", "Esperteza demais espanta a sabedoria", "Quem segura duas coisas deixa uma escapar", "Esperar e esperar faz doer a barriga"], exQ: "O que vamos jantar hoje?", exO: ["Arroz com feijão", "Macarrão", "Peixe grelhado", "Sopa e pão"] },
ar: { name: "العربية", h1: "محتار؟ أصابعك تعرف الجواب.", sub: "خياران ولمسة سريعة، بضع مرات. مدة ترددك تكشف ما تريده.", q: "ما الذي تريد أن تقرره؟", opt: "أضف خيارًا", ex: "هذا مثال. غيّر ما تشاء.", start: "ابدأ", yesno: "نعم أم لا", clear: "امسح", people: "كم شخصًا؟", two: "أضف خيارين على الأقل.", guess: "قبل أن نبدأ: أيها تتوقع أن يفوز؟", skip: "لا أعرف", warm: "إحماء. المس الشمس الأكبر بسرعة.", how: "الآن المس ما تريده. لا تفكر.", go: "هيا", slow: "أي واحد. المس فقط.", coin: "العملة تقول", feel: "ما شعورك؟", yes: "رائع!", no: "لا!", clearR: "هذا ما تريده", lean: "أنت تميل إلى هذا", tie: "تعادل تقريبًا مع {x}. كلاهما يناسبك.", sure: "مدى التأكد؟ نحو {n} من 10.", slowest: "أطول تردد لك كان بين {x} و{y}: {s} ثانية.", right: "تمامًا كما توقعت.", wrong: "توقعت {x}، لكن أصابعك لها رأي آخر.", see: "الآن بعد أن رأيته، تشعر…", rel: "بالارتياح", dis: "بخيبة أمل", relM: "إذن حُسم الأمر. انطلق.", disM: "هذا الشعور جواب أيضًا. ربما هو {x} في النهاية.", again: "العب مجددًا", fresh: "سؤال جديد", save: "احفظ كصورة", hist: "قرارات سابقة", glad: "هل سُررت به؟", y: "نعم", n: "لا", rec: "سُررت {a} من {b} مرات.", pass: "أعطِ الهاتف للشخص {n}", ready: "أنا مستعد", group: "الخيار الأعدل للجميع", person: "الشخص {n}", wants: "كم تريد كل خيار", note: "هذا يبيّن ما تريده، لا ما هو حكيم. في القرارات الكبيرة، نم ليلة ثم قرر.", why: "لماذا يقول التردد الحقيقة", whyT: "في مختبر، اختار 39 شخصًا بين وجبات خفيفة سبق أن قيّموها. كلما تقاربت الوجبتان، طال وقت اختيارهم.", same: "محبوبتان بالتساوي", far: "إحداهما أفضل بوضوح", sec: "ثانية", acc: "أسرع ثلث من اختياراتهم وافق تقييماتهم في {a}% من المرات. وأبطأ ثلث: {b}%.", src: "البيانات: Krajbich, Armel, Rangel 2010", priv: "لا شيء مما تكتبه يغادر هذا الجهاز.", safe: "هذا أهم من أن يكون لعبة", safeT: "إن كان جزء منك يفكر في الموت أو في إيذاء نفسك، فتحدث مع أحد الآن: شخص تثق به، أو خط مساعدة مجاني في بلدك. تجده على", safeE: "إن كنت في خطر الآن، فاتصل برقم الطوارئ المحلي.", back: "رجوع", photo: "أضف صورة", rm: "احذف", snd: "الصوت", lang: "اللغة", mean: ["حيث توجد الإرادة يوجد الطريق", "كثرة الدهاء تُذهب الحكمة", "من أمسك شيئين أفلت أحدهما", "كثرة الانتظار توجع البطن"], exQ: "ماذا نأكل الليلة؟", exO: ["أرز مقلي", "معكرونة", "سمك مشوي", "حساء وخبز"] },
hi: { name: "हिन्दी", h1: "तय नहीं हो रहा? आपकी उंगलियाँ जानती हैं।", sub: "दो विकल्प, एक झटपट टैप, कुछ बार। आप कितना हिचकते हैं, वही राज़ खोलता है।", q: "आप क्या तय कर रहे हैं?", opt: "विकल्प जोड़ें", ex: "यह एक उदाहरण है। कुछ भी बदलें।", start: "शुरू करें", yesno: "हाँ या नहीं", clear: "मिटाएँ", people: "कितने लोग?", two: "कम से कम दो विकल्प जोड़ें।", guess: "शुरू करने से पहले: आपको क्या लगता है, कौन जीतेगा?", skip: "पता नहीं", warm: "तैयारी। बड़े सूरज को जल्दी छुएँ।", how: "अब जो चाहिए उसे छुएँ। सोचिए मत।", go: "चलो", slow: "कोई भी। बस छू दें।", coin: "सिक्का कहता है", feel: "कैसा लगा?", yes: "बढ़िया!", no: "अरे नहीं", clearR: "आप यही चाहते हैं", lean: "आपका झुकाव इधर है", tie: "{x} के साथ लगभग बराबरी। दोनों ठीक रहेंगे।", sure: "कितना पक्का? 10 में से लगभग {n}।", slowest: "सबसे लंबी हिचक: {x} या {y}, {s} सेकंड।", right: "वही, जो आपने सोचा था।", wrong: "आपने {x} सोचा था। आपकी उंगलियाँ सहमत नहीं हैं।", see: "अब इसे देखकर आपको लगता है…", rel: "राहत", dis: "निराशा", relM: "तो तय रहा। आगे बढ़ें।", disM: "यह एहसास भी एक जवाब है। शायद आखिर {x} ही सही है।", again: "फिर खेलें", fresh: "नया सवाल", save: "तस्वीर सहेजें", hist: "पिछले फ़ैसले", glad: "क्या आप खुश हुए?", y: "हाँ", n: "नहीं", rec: "{b} में से {a} बार खुश।", pass: "फ़ोन व्यक्ति {n} को दें", ready: "मैं तैयार हूँ", group: "सबके लिए सबसे उचित विकल्प", person: "व्यक्ति {n}", wants: "आप हर एक को कितना चाहते हैं", note: "यह बताता है कि आप क्या चाहते हैं, यह नहीं कि क्या समझदारी है। बड़े फ़ैसलों पर एक रात सोच लें।", why: "हिचक सच क्यों बताती है", whyT: "एक प्रयोगशाला में 39 लोगों ने उन नाश्तों में से चुना जिन्हें वे अंक दे चुके थे। दो नाश्ते जितने बराबर थे, उतना ज़्यादा समय लगा।", same: "बराबर पसंद", far: "साफ़ बेहतर", sec: "सेकंड", acc: "उनके सबसे तेज़ एक-तिहाई चुनाव उनके अपने अंकों से {a}% बार मेल खाए। सबसे धीमे एक-तिहाई: {b}%।", src: "डेटा: Krajbich, Armel, Rangel 2010", priv: "आप जो लिखते हैं वह इस डिवाइस से बाहर नहीं जाता।", safe: "यह खेल के लिए बहुत अहम है", safeT: "अगर आपका मन मरने या खुद को चोट पहुँचाने की सोच रहा है, तो कृपया अभी किसी से बात करें: कोई भरोसेमंद व्यक्ति, या आपके देश की मुफ़्त हेल्पलाइन। वह यहाँ मिलेगी:", safeE: "अगर आप अभी खतरे में हैं, तो स्थानीय आपातकालीन नंबर पर फ़ोन करें।", back: "वापस", photo: "फ़ोटो जोड़ें", rm: "हटाएँ", snd: "आवाज़", lang: "भाषा", mean: ["जहाँ चाह, वहाँ राह", "ज़्यादा चतुराई समझ को भगा देती है", "जो दो पकड़े, उसका एक छूट जाता है", "इंतज़ार करते-करते पेट दुखने लगता है"], exQ: "आज रात क्या खाएँ?", exO: ["बिरयानी", "दाल चावल", "पनीर रोटी", "नूडल्स"] },
zh: { name: "中文", h1: "拿不定主意？你的手指早就知道。", sub: "两个选项，快速点一下，来几轮。你犹豫多久，就暴露了你的心意。", q: "你要决定什么？", opt: "添加选项", ex: "这是示例，随便改。", start: "开始", yesno: "是或否", clear: "清空", people: "几个人？", two: "至少添加两个选项。", guess: "开始之前：你觉得哪个会赢？", skip: "不知道", warm: "热身。快点击更大的太阳。", how: "现在点你想要的。别思考。", go: "出发", slow: "随便哪个，点就行。", coin: "硬币说", feel: "你感觉如何？", yes: "太好了！", no: "哎，不要", clearR: "这就是你想要的", lean: "你偏向这个", tie: "和{x}几乎打平，选哪个都行。", sure: "有多确定？十次里大约{n}次。", slowest: "你犹豫最久的是{x}和{y}：{s}秒。", right: "和你预料的一样。", wrong: "你以为是{x}，你的手指不同意。", see: "现在看到结果，你觉得……", rel: "松了口气", dis: "有点失望", relM: "那就定了，去吧。", disM: "这种感觉也是答案。也许其实是{x}。", again: "再玩一次", fresh: "新问题", save: "保存图片", hist: "以前的选择", glad: "你满意吗？", y: "是", n: "否", rec: "{b}次中有{a}次满意。", pass: "把手机交给第{n}个人", ready: "准备好了", group: "对大家最公平的选择", person: "第{n}人", wants: "你对每个选项的渴望程度", note: "这显示的是你想要什么，不是什么更明智。大事请睡一觉再定。", why: "为什么犹豫会说真话", whyT: "实验室里，39个人在自己打过分的零食之间做选择。两样越接近，他们花的时间越长。", same: "一样喜欢", far: "明显更好", sec: "秒", acc: "他们最快的三分之一选择，有{a}%符合自己的打分。最慢的三分之一：{b}%。", src: "数据：Krajbich, Armel, Rangel 2010", priv: "你输入的内容不会离开这台设备。", safe: "这件事太重要，不适合游戏", safeT: "如果你心里有一部分在想死或伤害自己，请现在就和人谈谈：你信任的人，或你所在国家的免费求助热线。可以在这里找到：", safeE: "如果你现在有危险，请拨打当地紧急电话。", back: "返回", photo: "添加照片", rm: "移除", snd: "声音", lang: "语言", mean: ["有志者事竟成", "聪明过头，智慧就跑了", "手抓两样，必失一样", "等啊等，等得肚子疼"], exQ: "今晚吃什么？", exO: ["炒饭", "面条", "烤鱼", "火锅"] },
id: { name: "Bahasa Indonesia", h1: "Bingung memilih? Jarimu sudah tahu.", sub: "Dua pilihan, satu ketukan cepat, beberapa kali. Lamanya kamu ragu membuka rahasiamu.", q: "Kamu mau memutuskan apa?", opt: "Tambah pilihan", ex: "Ini contoh. Ubah sesukamu.", start: "Mulai", yesno: "Ya atau tidak", clear: "Hapus", people: "Berapa orang?", two: "Tambahkan minimal dua pilihan.", guess: "Sebelum mulai: menurutmu mana yang menang?", skip: "Tidak tahu", warm: "Pemanasan. Ketuk matahari yang lebih besar, cepat.", how: "Sekarang ketuk yang kamu mau. Jangan dipikir.", go: "Ayo", slow: "Yang mana saja. Ketuk.", coin: "Koin berkata", feel: "Bagaimana rasanya?", yes: "Asyik!", no: "Yah, jangan", clearR: "Inilah yang kamu mau", lean: "Kamu condong ke sini", tie: "Hampir seri dengan {x}. Dua-duanya cocok.", sure: "Seberapa yakin? Sekitar {n} dari 10.", slowest: "Kamu paling lama ragu antara {x} dan {y}: {s} detik.", right: "Persis seperti dugaanmu.", wrong: "Kamu menduga {x}. Jarimu tidak setuju.", see: "Setelah melihatnya, kamu merasa…", rel: "Lega", dis: "Kecewa", relM: "Berarti beres. Lanjut.", disM: "Perasaan itu juga jawaban. Mungkin memang {x}.", again: "Main lagi", fresh: "Pertanyaan baru", save: "Simpan gambar", hist: "Pilihan sebelumnya", glad: "Kamu senang?", y: "Ya", n: "Tidak", rec: "Senang {a} dari {b} kali.", pass: "Berikan ponsel ke orang ke-{n}", ready: "Aku siap", group: "Pilihan paling adil untuk semua", person: "Orang ke-{n}", wants: "Seberapa kamu mau masing-masing", note: "Ini menunjukkan apa yang kamu mau, bukan apa yang bijak. Untuk keputusan besar, pikirkan semalam dulu.", why: "Mengapa ragu itu jujur", whyT: "Di laboratorium, 39 orang memilih camilan yang sudah mereka nilai. Makin mirip nilainya, makin lama mereka memilih.", same: "Sama disukai", far: "Jelas lebih baik", sec: "detik", acc: "Sepertiga pilihan tercepat cocok dengan nilai mereka sendiri {a}% dari waktu. Sepertiga paling lambat: {b}%.", src: "Data: Krajbich, Armel, Rangel 2010", priv: "Yang kamu ketik tidak keluar dari perangkat ini.", safe: "Ini terlalu penting untuk permainan", safeT: "Jika sebagian dirimu berpikir untuk mati atau menyakiti diri, bicaralah dengan seseorang sekarang: orang yang kamu percaya, atau layanan bantuan gratis di negaramu. Temukan di", safeE: "Jika kamu dalam bahaya sekarang, hubungi nomor darurat setempat.", back: "Kembali", photo: "Tambah foto", rm: "Buang", snd: "Suara", lang: "Bahasa", mean: ["Di mana ada kemauan, di situ ada jalan", "Terlalu pintar mengusir kebijaksanaan", "Pegang dua, satu terlepas", "Menunggu terus bikin sakit perut"], exQ: "Makan apa malam ini?", exO: ["Nasi goreng", "Mi ayam", "Ikan bakar", "Soto"] },
ru: { name: "Русский", h1: "Не можешь решить? Пальцы уже знают.", sub: "Два варианта, одно быстрое касание, несколько раз. Долгое сомнение тебя выдаёт.", q: "Что нужно решить?", opt: "Добавить вариант", ex: "Это пример. Меняй что угодно.", start: "Начать", yesno: "Да или нет", clear: "Очистить", people: "Сколько человек?", two: "Добавь хотя бы два варианта.", guess: "Сначала скажи: что, по-твоему, победит?", skip: "Не знаю", warm: "Разминка. Быстро нажми на большее солнце.", how: "Теперь жми на то, чего хочешь. Не думай.", go: "Поехали", slow: "Любой. Просто нажми.", coin: "Монета говорит", feel: "Что чувствуешь?", yes: "Отлично!", no: "О нет", clearR: "Вот чего ты хочешь", lean: "Ты склоняешься сюда", tie: "Почти ничья с вариантом «{x}». Подойдёт любой.", sure: "Насколько точно? Примерно {n} из 10.", slowest: "Дольше всего ты сомневался: {x} или {y}, {s} с.", right: "Как ты и думал.", wrong: "Ты ждал «{x}». Пальцы не согласны.", see: "Теперь, когда ты это видишь, ты чувствуешь…", rel: "Облегчение", dis: "Разочарование", relM: "Значит, решено. Вперёд.", disM: "Это чувство тоже ответ. Может, всё-таки {x}.", again: "Ещё раз", fresh: "Новый вопрос", save: "Сохранить картинку", hist: "Прошлые решения", glad: "Доволен?", y: "Да", n: "Нет", rec: "Доволен: {a} из {b}.", pass: "Передай телефон: человек {n}", ready: "Готов", group: "Самый честный выбор для всех", person: "Человек {n}", wants: "Насколько ты хочешь каждый", note: "Это показывает, чего ты хочешь, а не что разумно. Большие решения лучше отложить до утра.", why: "Почему сомнение говорит правду", whyT: "В лаборатории 39 человек выбирали между закусками, которым сами дали оценки. Чем ближе были две закуски, тем дольше они думали.", same: "Нравятся одинаково", far: "Одна явно лучше", sec: "секунд", acc: "Самая быстрая треть их выборов совпала с их же оценками в {a}% случаев. Самая медленная треть: {b}%.", src: "Данные: Krajbich, Armel, Rangel 2010", priv: "Ничто из введённого не покидает это устройство.", safe: "Это слишком важно для игры", safeT: "Если часть тебя думает о смерти или о том, чтобы причинить себе вред, поговори с кем-нибудь прямо сейчас: с человеком, которому доверяешь, или с бесплатной линией помощи в твоей стране. Её можно найти на", safeE: "Если ты сейчас в опасности, позвони по местному номеру экстренной помощи.", back: "Назад", photo: "Добавить фото", rm: "Убрать", snd: "Звук", lang: "Язык", mean: ["Где есть желание, там есть и путь", "Избыток ума прогоняет мудрость", "Кто держит двоих, одного упустит", "От долгого ожидания болит живот"], exQ: "Что едим сегодня вечером?", exO: ["Плов", "Паста", "Рыба на гриле", "Суп с хлебом"] },
};
const METHALI = ["Penye nia pana njia", "Akili nyingi huondoa maarifa", "Mshika mawili moja humponyoka", "Ngoja ngoja huumiza matumbo"];
if (typeof module === "object") module.exports = { L, METHALI };

{
const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("chagua." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("chagua." + k, JSON.stringify(v)); } catch {} } };
const guess = (navigator.languages || [navigator.language || "en"]).map((l) => l.slice(0, 2)).find((l) => L[l]) || "en";
let lang = store.get("lang", guess), sound = store.get("sound", true), T = L[lang] || L.en;
const t = (k, v = {}) => T[k].replace(/\{(\w)\}/g, (_, x) => v[x]);

// ---- cloth: ground, dark, bright, light
const DYE = [["#c4102f", "#170a0c", "#ffc928", "#fff3d6"], ["#1440a8", "#071538", "#ff7f1f", "#eaf2ff"], ["#ffc21a", "#1b1204", "#c4102f", "#fff8e0"], ["#6a1b8f", "#1d0629", "#ffd94a", "#f8e9ff"],
  ["#f05a0c", "#210b00", "#fff1d0", "#ffe08a"], ["#007a4d", "#00190f", "#ffd23f", "#e2fff1"], ["#101312", "#000", "#fffaf0", "#ff4d3d"], ["#e8337f", "#2c0516", "#fff0a8", "#ffe3ef"]];
const korosho = "M29 2C15 6 5 16 6 27c1 8 9 12 16 11 9-1 14-10 10-17-3-5-9-5-11-1 0-8 3-14 8-18Z";
const flower = (r, n, w) => Array.from({ length: n }, (_, i) => `<ellipse cx="20" cy="${20 - r}" rx="${w}" ry="${r * .72}" transform="rotate(${i * 360 / n} 20 20)"/>`).join("");
const star = (n, a, b) => `<path d="M${Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a, q = i * Math.PI / n; return (20 + r * Math.sin(q)).toFixed(2) + " " + (20 - r * Math.cos(q)).toFixed(2); }).join("L")}Z"/>`;
const MOTIF = [
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${d}"/><g fill="${b}">${flower(11, 8, 4)}</g><circle cx="20" cy="20" r="5.4" fill="${l}"/><circle cx="20" cy="20" r="2.4" fill="${g}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${l}"/><g transform="translate(3 2.4) scale(.86)"><path d="${korosho}" fill="${d}"/><path d="${korosho}" fill="${b}" transform="translate(7.4 5.2) scale(.62)"/><circle cx="24" cy="14.6" r="2.6" fill="${l}"/></g>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${b}"/><g fill="${d}">${star(12, 18, 12)}</g><g fill="${l}">${star(8, 11.5, 6.4)}</g><circle cx="20" cy="20" r="3.4" fill="${b}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${d}"/><circle cx="20" cy="20" r="15.6" fill="${b}"/><circle cx="20" cy="20" r="12" fill="${d}"/><circle cx="20" cy="20" r="8.4" fill="${l}"/><circle cx="20" cy="20" r="4.6" fill="${g === l ? d : g}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${l}"/><g fill="${d}">${flower(12.4, 5, 5.4)}</g><g fill="${b}">${flower(9.6, 5, 2.6)}</g><circle cx="20" cy="20" r="3.6" fill="${l}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${b}"/><path d="M20 3v34M3 20h34M8 8l24 24M32 8 8 32" stroke="${d}" stroke-width="2.6"/><g fill="${d}"><circle cx="20" cy="20" r="8.6"/></g><circle cx="20" cy="20" r="5.4" fill="${l}"/>`,
];
const svg = (w, body, vb = w) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 ${vb} ${vb}">${body}</svg>`, uri = (s) => "data:image/svg+xml," + encodeURIComponent(s);
const BORDER = [
  ([g, d, b, l]) => `<path fill="${d}" d="M0 0h36v36H0z"/><path fill="${b}" d="M18 2 34 18 18 34 2 18Z"/><circle cx="18" cy="18" r="7" fill="${d}"/><circle cx="18" cy="18" r="3" fill="${l}"/><g fill="${l}"><circle r="4"/><circle cx="36" r="4"/><circle cy="36" r="4"/><circle cx="36" cy="36" r="4"/></g>`,
  ([g, d, b, l]) => `<path fill="${b}" d="M0 0h36v36H0z"/><path fill="${d}" d="M0 0h18L0 18ZM36 36H18l18-18ZM18 0h18v18Z M0 18v18h18Z"/><circle cx="18" cy="18" r="6" fill="${l}"/>`,
  ([g, d, b, l]) => `<path fill="${d}" d="M0 0h36v36H0z"/><g fill="none" stroke="${b}" stroke-width="4"><path d="M0 9 9 0l9 9 9-9 9 9M0 27l9-9 9 9 9-9 9 9"/></g><g fill="${l}"><circle cx="9" cy="10" r="3"/><circle cx="27" cy="10" r="3"/><circle cx="9" cy="28" r="3"/><circle cx="27" cy="28" r="3"/></g>`,
];
const FIELD = [([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g fill="${b}" opacity=".85"><circle cx="13" cy="13" r="4.4"/><circle cx="40" cy="40" r="4.4"/></g><g fill="${d}" opacity=".55"><circle cx="40" cy="13" r="2.6"/><circle cx="13" cy="40" r="2.6"/></g>`,
  ([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g fill="${d}" opacity=".5"><path d="${korosho}" transform="translate(3 3) scale(.56)"/><path d="${korosho}" transform="translate(51 51) rotate(180) scale(.56)"/></g><g fill="${b}"><circle cx="40" cy="13" r="3"/><circle cx="13" cy="40" r="3"/></g>`,
  ([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g stroke="${b}" stroke-width="3" opacity=".8"><path d="M13 6v14M6 13h14M40 33v14M33 40h14"/></g><circle cx="40" cy="13" r="3.4" fill="${d}" opacity=".6"/><circle cx="13" cy="40" r="3.4" fill="${d}" opacity=".6"/>`];
const art = DYE.map((c, i) => ({ c, pindo: uri(svg(36, BORDER[i % 3](c))), field: uri(svg(54, FIELD[(i * 2 + 1) % 3](c))), motif: uri(svg(320, MOTIF[i % 6](c), 40)) }));
const look = (o) => art[o.dye % art.length];
const cloth = (o) => { const a = look(o); return `<div class="cloth" style='background-image:url("${a.pindo}")'><div class="mji" style='background-image:url("${a.field}");border-color:${a.c[3]}'><img class="motif" alt="" src="${o.photo || a.motif}"><div class="jina" dir="auto" style="border-color:${a.c[1]}">${esc(o.name)}</div></div></div>`; };

// Shrink each saying until whole words fit; only then may a very long word break.
function fitAll() { for (const j of document.querySelectorAll(".jina")) { j.style.fontSize = ""; j.style.overflowWrap = "normal"; let z = parseFloat(getComputedStyle(j).fontSize); const min = j.closest(".line") ? 6 : 11, box = j.parentElement, room = () => { const c = getComputedStyle(box); return box.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); }, w = room(); while (z > min && (j.scrollWidth > j.clientWidth + 1 || j.offsetWidth > w + 1 || j.offsetHeight > box.clientHeight * .5)) j.style.fontSize = (z = Math.max(min, z - Math.max(.7, z * .06))) + "px"; if (z <= min) j.style.overflowWrap = ""; } }
document.fonts?.ready.then(fitAll); addEventListener("resize", fitAll);

// ---- sound: two small drums
let ac;
const drum = (f = 150, v = .5) => { if (!sound) return; try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.frequency.setValueAtTime(f * 1.7, n); o.frequency.exponentialRampToValueAtTime(f * .6, n + .16); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + .26); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + .28); } catch {} };
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch {} };

// ---- state
let dyes = 0; const opt = (name, photo) => ({ name, photo, dye: dyes++ });
const example = () => { dyes = 0; return { q: T.exQ, options: T.exO.map((n) => opt(n)), people: 1, sample: true }; };
let S = store.get("draft", null); if (!S?.options?.length) S = example(); dyes = Math.max(0, ...S.options.map((o) => o.dye + 1));
let game = null, view = "home", timers = [];
const later = (f, ms) => { const id = setTimeout(f, ms); timers.push(id); return id; };
const keep = () => store.set("draft", { ...S, options: S.options.map((o) => ({ ...o, photo: undefined })) });
const real = () => { const seen = new Set(); return S.options.filter((o) => { const k = o.name.trim().toLowerCase(); return k && !seen.has(k) && seen.add(k); }); };
const app = $("#app main");
function show(name, html) { timers.forEach(clearTimeout); timers = []; document.onkeydown = null; view = name; app.onclick = null; app.innerHTML = html; fitAll(); scrollTo(0, 0); }
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.4"/></svg>', X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// ---- home
function lineHTML() { const o = real(); return `<div class="line${o.length > 4 ? " many" : ""}" aria-hidden="true">${o.map((x) => `<div class="hang">${cloth(x)}</div>`).join("")}</div>`; }
function rowsHTML() { return S.options.map((o, i) => `<div class="row"><label class="chip" style='background-image:url("${look(o).pindo}")' title="${esc(T.photo)}">${o.photo ? `<img alt="" src="${o.photo}">` : PLUS}<input type="file" accept="image/*" data-photo="${i}" aria-label="${esc(T.photo)}" style="position:absolute;inset:0;opacity:0"></label><input id="o${i}" dir="auto" maxlength="60" data-name="${i}" value="${esc(o.name)}" aria-label="${esc(T.opt)}"><button class="ic" data-rm="${i}" aria-label="${esc(T.rm)}: ${esc(o.name)}">${X}</button></div>`).join("") + (S.options.length < 8 ? `<div class="row"><span class="chip" style="border:2px dashed var(--line)"></span><input id="new" dir="auto" maxlength="60" placeholder="${esc(T.opt)}" enterkeyhint="next" aria-label="${esc(T.opt)}"></div>` : ""); }
function home() {
  const old = store.get("log", []), done = old.filter((x) => x.glad !== null && x.glad !== undefined);
  show("home", `<div class="home"><div><h1>${esc(T.h1)}</h1><p>${esc(T.sub)}</p><div id="line">${lineHTML()}</div></div>
  <div class="setup"><input class="q" id="q" dir="auto" maxlength="90" value="${esc(S.q)}" placeholder="${esc(T.q)}" aria-label="${esc(T.q)}"><div id="rows" style="display:grid;gap:8px">${rowsHTML()}</div>
  <p class="small dim" id="ex" ${S.sample ? "" : "hidden"}>${esc(T.ex)}</p>
  <div class="tools"><button class="lnk" id="yn">${esc(T.yesno)}</button><button class="lnk" id="clr">${esc(T.clear)}</button><div class="step"><span class="small">${esc(T.people)}</span><button id="less" aria-label="-1">−</button><output id="ppl">${S.people}</output><button id="more" aria-label="+1">+</button></div></div>
  <div class="bar"><button class="go" id="start">${esc(T.start)}</button></div><p class="small dim" id="need" role="status"></p><p class="small dim">${esc(T.priv)}</p></div>
  ${old.length ? `<section class="wide setup"><h2>${esc(T.hist)}</h2>${done.length ? `<p>${esc(t("rec", { a: done.filter((x) => x.glad).length, b: done.length }))}</p>` : ""}<ul class="old">${old.slice(0, 8).map((x, i) => `<li><span dir="auto"><b>${esc(x.w)}</b>${x.q ? `<br><small class="dim">${esc(x.q)}</small>` : ""}</span><small>${esc(T.glad)}</small><button class="mini" data-glad="${i}" data-v="1" aria-pressed="${x.glad === true}">${esc(T.y)}</button><button class="mini" data-glad="${i}" data-v="" aria-pressed="${x.glad === false}">${esc(T.n)}</button></li>`).join("")}</ul></section>` : ""}
  <section class="wide sci"><h2>${esc(T.why)}</h2><div class="big"><div><p>${esc(T.whyT)}</p></div><div><p><b style="font-weight:600">${esc(t("acc", { a: 88, b: 67 }))}</b></p></div></div>${chart()}<p class="src dim">${esc(T.src)} · <a href="https://doi.org/10.1038/nn.2635">doi.org/10.1038/nn.2635</a></p></section></div>`);
  const changed = () => { S.sample = false; $("#ex").hidden = true; $("#line").innerHTML = lineHTML(); fitAll(); $("#need").textContent = ""; keep(); };
  let busy = false; const redraw = (focus) => { if (busy) return; busy = true; document.activeElement?.blur?.(); $("#rows").innerHTML = rowsHTML(); busy = false; changed(); if (focus) $(focus)?.focus(); };
  const add = (raw) => { const names = raw.split(/[\n,;،、，]+/).map((s) => s.trim()).filter(Boolean); if (!names.length) return false; if (S.sample) S.options = []; for (const n of names) if (S.options.length < 8) S.options.push(opt(n.slice(0, 60))); return true; };
  $("#q").oninput = (e) => { S.q = e.target.value; keep(); };
  $("#rows").oninput = (e) => { const i = e.target.dataset.name; if (i !== undefined) { S.options[i].name = e.target.value; changed(); } };
  $("#rows").onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (e.target.id === "new") { if (add(e.target.value)) redraw("#new"); } else $("#new")?.focus(); } };
  $("#rows").addEventListener("paste", (e) => { const s = e.clipboardData?.getData("text") || ""; if (e.target.id === "new" && /[\n,;]/.test(s)) { e.preventDefault(); if (add(s)) redraw("#new"); } });
  $("#rows").onchange = async (e) => {
    if (e.target.id === "new") { if (!busy && add(e.target.value)) { e.target.value = ""; setTimeout(() => view === "home" && redraw(), 0); } return; }
    const i = e.target.dataset.photo; if (i === undefined || !e.target.files[0]) return;
    try { const o = S.options[i], b = await createImageBitmap(e.target.files[0]), c = document.createElement("canvas"), m = Math.min(b.width, b.height); c.width = c.height = 360; c.getContext("2d").drawImage(b, (b.width - m) / 2, (b.height - m) / 2, m, m, 0, 0, 360, 360); o.photo = c.toDataURL("image/jpeg", .82); redraw(); } catch {}
  };
  app.onclick = (e) => {
    const b = e.target.closest("button"); if (!b || view !== "home") return;
    if (b.dataset.rm) { S.options.splice(b.dataset.rm, 1); redraw("#new"); }
    else if (b.dataset.glad) { old[b.dataset.glad].glad = !!b.dataset.v; store.set("log", old); home(); }
    else if (b.id === "clr") { dyes = 0; S = { q: "", options: [], people: S.people, sample: false }; keep(); home(); $("#q").focus(); }
    else if (b.id === "yn") { dyes = 0; S = { q: S.sample ? "" : S.q, options: [opt(T.y), opt(T.n)], people: S.people, sample: false }; keep(); home(); $("#q").focus(); }
    else if (b.id === "less" || b.id === "more") { S.people = Math.min(8, Math.max(1, S.people + (b.id === "more" ? 1 : -1))); $("#ppl").textContent = S.people; keep(); }
    else if (b.id === "start") { const n = $("#new"); if (n?.value.trim()) { add(n.value); n.value = ""; } if (real().length < 2) { $("#need").textContent = T.two; $("#new")?.focus(); } else if (GRAVE.test([S.q, ...S.options.map((o) => o.name)].join(" \n "))) safe(); else { drum(110); begin(); } }
  };
}
const GAP = [1.94, 1.87, 1.75, 1.53, 1.41, 1.38];
function chart() { return `<div role="img" aria-label="${esc(T.same)}: 1.94 ${esc(T.sec)}. ${esc(T.far)}: 1.38 ${esc(T.sec)}." style="display:grid;gap:7px;direction:ltr">${GAP.map((s, i) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 3.2em;gap:10px;align-items:center"><div style="height:24px;width:${s / 1.94 * 100}%;border-radius:3px;background:center/24px url('${art[[0, 4, 2, 5, 1, 3][i]].pindo}')"></div><b style="font-weight:900">${s.toFixed(1)}</b></div>`).join("")}<div style="display:flex;justify-content:space-between;order:-1" class="small"><span dir="auto">${esc(T.same)}</span><span dir="auto">${esc(T.sec)}</span></div><span dir="auto" class="small" style="text-align:left">${esc(T.far)}</span></div>`; }

// Not everything belongs in a game.
const GRAVE = /suicid|kill (my|him|her|them)self|end my life|want to die|self.?harm|cut myself|kujiua|nijiue|kujiumiza|me tuer|matarme|quitarme la vida|suic[íi]d|me matar|tirar minha vida|انتحار|أقتل نفسي|اقتل نفسي|आत्महत्या|खुदकुशी|自杀|自殺|想死|自残|bunuh diri|самоуби|покончить с собой|убить себя/i;
function safe() { show("safe", `<div class="mid"><h2>${esc(T.safe)}</h2><p>${esc(T.safeT)} <a href="https://findahelpline.com">findahelpline.com</a></p><p><b style="font-weight:600">${esc(T.safeE)}</b></p><button class="alt" id="bk">${esc(T.back)}</button></div>`); $("#bk").onclick = home; }

// ---- play
function begin() { game = { opts: real(), players: [], n: S.people, q: S.q.trim() }; turn(); }
function turn() {
  const p = game.players.length + 1; game.now = { guess: null, engine: null, pace: [] };
  if (game.n > 1) { show("pass", `<div class="mid"><h2>${esc(t("pass", { n: p }))}</h2>${game.q ? `<p dir="auto">${esc(game.q)}</p>` : ""}<p dir="auto">${game.opts.map((o) => esc(o.name)).join(" · ")}</p><button class="go" id="ok">${esc(T.ready)}</button></div>`); $("#ok").onclick = () => { drum(130); warm(0); }; }
  else ask();
}
function ask() {
  show("ask", `<div class="mid"><h2>${esc(T.guess)}</h2><div class="pick">${game.opts.map((o, i) => `<button class="alt" data-i="${i}"><span class="chip" style='background-image:url("${look(o).pindo}")'>${o.photo ? `<img alt="" src="${o.photo}">` : ""}</span><span dir="auto">${esc(o.name)}</span></button>`).join("")}<button class="lnk" data-i="">${esc(T.skip)}</button></div></div>`);
  app.onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b || view !== "ask") return; drum(130); game.now.guess = b.dataset.i === "" ? null : +b.dataset.i; warm(0); };
}
// One timed choice between two halves of the screen.
function versus(html, k, done, slowNote) {
  $("#pair").innerHTML = html; fitAll(); let start = 0, open = false;
  requestAnimationFrame(() => requestAnimationFrame((n) => { start = n; open = true; }));
  const pick = (side, when) => { if (!open) return; open = false; const s = (Math.max(when, start) - start) / 1000, bs = $("#pair").children; bs[side].classList.add("won"); bs[1 - side].classList.add("lost"); drum(side ? 190 : 140); buzz(12); later(() => done(side, document.hidden ? null : s), 240); };
  [...$("#pair").children].forEach((b, i) => { b.onpointerdown = (e) => { e.preventDefault(); pick(i, e.timeStamp || performance.now()); }; b.onclick = (e) => { if (e.detail === 0) pick(i, performance.now()); }; });
  document.onkeydown = (e) => { if (e.key === "ArrowLeft") pick(0, e.timeStamp); if (e.key === "ArrowRight") pick(1, e.timeStamp); };
  if (slowNote) later(() => { if (open) $("#say").textContent = T.slow; }, 4500);
}
const sun = (r) => `<span class="sun"><svg width="${r * 2}" height="${r * 2}" viewBox="0 0 40 40"><g fill="var(--sun)">${star(14, 19.5, 14.5)}</g><circle cx="20" cy="20" r="11.5" fill="${DYE[4][0]}"/></svg></span>`;
function warm(k) {
  if (k === 0) show("warm", `<div class="play"><h2 id="say" role="status">${esc(T.warm)}</h2><div class="pair" id="pair"></div></div>`);
  if (k === 4) { show("how", `<div class="mid"><h2>${esc(T.how)}</h2><button class="go" id="ok">${esc(T.go)}</button></div>`); $("#ok").onclick = () => { drum(110); play(); }; return; }
  const big = Math.random() < .5 ? 0 : 1, sizes = [0, 0]; sizes[big] = 62; sizes[1 - big] = 36 + k * 3;
  versus(sizes.map((r, i) => `<button aria-label="${i === big ? "●" : "·"}">${sun(r)}</button>`).join(""), k, (side, s) => { if (side === big && s && s < 2) game.now.pace.push(s); warm(k + 1); });
}
function play() {
  const n = game.opts.length, m = game.now, x = m.pace.sort((a, b) => a - b), base = x.length ? x[x.length >> 1] : .5;
  // Tapping speed from the warm-up sets where this person's thinking time begins.
  m.engine = Engine.make(n, { count: 900, prior: { a: [Math.log(2.3), .3], t0: [Math.log(Math.min(1.2, Math.max(.35, base * 1.3))), .3], s: [Math.log(.6), .55] } });
  m.min = n === 2 ? 3 : Math.max(5, n + 1); m.max = n === 2 ? 5 : Math.min(18, 6 + 2 * n);
  show("play", `<div class="play"><div class="rope" aria-hidden="true"><i id="rp" style="width:0"></i></div>${n === 2 ? `<div class="mid" id="toss"></div>` : `<div class="pair" id="pair"></div>`}<p class="dim" id="say" role="status" style="min-height:1.6em;text-align:center"></p></div>`);
  n === 2 ? toss(0) : duel(0);
}
const enough = (k) => { const m = game.now, o = m.engine.odds(); $("#rp").style.width = Math.min(100, 100 * k / m.max) + "%"; return k >= m.max || k >= m.min && Math.max(...o) > .88; };
function duel(k) {
  if (enough(k)) return finish();
  const [i, j] = game.now.engine.next(); $("#say").textContent = "";
  versus([i, j].map((q) => `<button aria-label="${esc(game.opts[q].name)}">${cloth(game.opts[q])}</button>`).join(""), k, (side, s) => { game.now.engine.tap(side ? j : i, side ? i : j, s); later(() => duel(k + 1), 60); }, true);
}
function toss(k) {
  if (enough(k)) return finish();
  const m = game.now, p = m.engine.past, ups = p.filter((d) => d.shown === 0).length; let side = Math.random() < .5 ? 0 : 1; if (k > 1 && ups === k) side = 1; if (k > 1 && ups === 0) side = 0;
  $("#toss").innerHTML = `<p>${esc(T.coin)}</p><div class="coin spin">${cloth({ ...game.opts[side] })}</div><h2>${esc(T.feel)}</h2><div class="two"><button id="ya" disabled>${esc(T.yes)}</button><button id="na" disabled>${esc(T.no)}</button></div>`;
  fitAll(); $(".coin .cloth").style.visibility = "hidden"; drum(260, .3); let start = 0, open = false;
  later(() => { $(".coin .cloth").style.visibility = ""; $("#ya").disabled = $("#na").disabled = false; drum(120); requestAnimationFrame((n) => { start = n; open = true; }); }, matchMedia("(prefers-reduced-motion:reduce)").matches ? 200 : 800);
  const say = (good, when) => { if (!open) return; open = false; drum(good ? 190 : 100); buzz(12); m.engine.tap(good ? side : 1 - side, good ? 1 - side : side, document.hidden ? null : (when - start) / 1000); p[p.length - 1].shown = side; later(() => toss(k + 1), 260); };
  [["#ya", true], ["#na", false]].forEach(([s, g]) => { $(s).onpointerdown = (e) => { e.preventDefault(); say(g, e.timeStamp); }; $(s).onclick = (e) => { if (e.detail === 0) say(g, performance.now()); }; });
  document.onkeydown = (e) => { if (e.key === "ArrowLeft") say(true, e.timeStamp); if (e.key === "ArrowRight") say(false, e.timeStamp); };
}
function finish() {
  const m = game.now, e = m.engine, o = e.odds(), u = e.liking(), order = o.map((_, i) => i).sort((a, b) => o[b] - o[a] || u[b] - u[a]);
  const lo = Math.min(...u), hi = Math.max(...u), slow = e.past.filter((d) => d.seconds && d.seconds < 12).sort((a, b) => b.seconds - a.seconds)[0];
  game.players.push({ order, odds: o, want: u.map((x) => hi > lo ? (x - lo) / (hi - lo) : 1), guess: m.guess, slow });
  if (game.players.length < game.n) turn(); else result();
}
function result() {
  const g = game, solo = g.n === 1, p = g.players[0], N = g.opts.map((o) => o.name); let win, second, want, sure = 0;
  if (solo) { [win, second] = p.order; want = p.want; sure = p.odds[win]; }
  else { // fair: nobody is stuck with something they really don't want, then the most joy
    const score = N.map((_, i) => { const w = g.players.map((q) => q.want[i]); return Math.min(...w) + .5 * w.reduce((a, b) => a + b) / w.length; }), r = score.map((_, i) => i).sort((a, b) => score[b] - score[a]); [win, second] = r;
    want = N.map((_, i) => g.players.reduce((s, q) => s + q.want[i], 0) / g.n);
  }
  const kind = solo ? (sure > .85 ? 0 : sure > .6 ? 1 : 2) : 0, x = (i) => N[i], bar = (i, w) => `<div><dt dir="auto">${esc(x(i))}</dt><dd><i style='width:${Math.max(4, w * 100).toFixed(0)}%;background-image:url("${look(g.opts[i]).pindo}")'></i></dd></div>`, by = want.map((_, i) => i).sort((a, b) => a === win ? -1 : b === win ? 1 : want[b] - want[a]);
  const head = solo ? [T.clearR, T.lean, t("tie", { x: x(second) })][kind] : T.group, sl = solo && p.slow && N.length > 2 ? p.slow : null, two = N.length === 2;
  show("result", `<div class="res"><div class="show">${cloth(g.opts[win])}</div><div class="facts"><h2 role="status">${esc(head)}</h2>${solo ? `<p>${esc(t("sure", { n: Math.min(10, Math.max(1, Math.round(sure * 10))) }))}</p>` : ""}
    ${solo && p.guess !== null ? `<p>${esc(p.guess === win ? T.right : t("wrong", { x: x(p.guess) }))}</p>` : ""}${sl ? `<p>${esc(t("slowest", { x: x(sl.win), y: x(sl.lose), s: sl.seconds.toFixed(1) }))}</p>` : ""}
    <p class="sayings" lang="sw">${METHALI[kind]}</p>${T.mean ? `<p class="small dim">${esc(T.mean[kind])}</p>` : ""}</div>
    ${solo ? `<div class="feel" id="feel"><p>${esc(T.see)}</p><div><button class="alt" data-f="1">${esc(T.rel)}</button><button class="alt" data-f="">${esc(T.dis)}</button></div></div>` : ""}
    <div>${two && solo ? "" : `<h2 style="font-size:20px;margin-bottom:12px">${esc(T.wants)}</h2><dl class="bars">${by.map((i) => bar(i, want[i])).join("")}</dl>`}${solo ? "" : g.players.map((q, k) => `<h2 style="font-size:17px;margin:20px 0 10px">${esc(t("person", { n: k + 1 }))}</h2><dl class="bars">${q.order.slice(0, 3).map((i) => bar(i, q.want[i])).join("")}</dl>`).join("")}</div>
    <div class="acts"><button class="go" id="fresh">${esc(T.fresh)}</button><button class="alt" id="again">${esc(T.again)}</button><button class="alt" id="save" hidden>${esc(T.save)}</button></div><p class="small dim">${esc(T.note)}</p></div>`);
  drum(90, .7); later(() => drum(140, .6), 160); later(() => drum(190, .6), 320); buzz([30, 60, 30]);
  const log = store.get("log", []); log.unshift({ q: g.q, w: x(win), at: Date.now(), glad: null }); store.set("log", log.slice(0, 60));
  $("#again").onclick = begin; $("#fresh").onclick = home;
  app.onclick = (e) => { const b = e.target.closest("[data-f]"); if (b && view === "result") { drum(b.dataset.f ? 190 : 100); $("#feel").innerHTML = `<p role="status"><b style="font-weight:600">${esc(b.dataset.f ? T.relM : t("disM", { x: x(second) }))}</b></p>`; } };
  // Drawn now, so that the tap itself can open the share sheet straight away.
  const file = poster(g, win).then((b) => new File([b], "chagua.png", { type: "image/png" })), save = $("#save"); save.hidden = false;
  save.onclick = async () => {
    try {
      const f = await file;
      if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
      const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {} // closing the share sheet is not an error
  };
}
// The answer as a picture to send to someone.
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function poster(g, win) {
  const o = g.opts[win], a = look(o), c = document.createElement("canvas"), W = c.width = 1080, H = c.height = 1350, x = c.getContext("2d");
  const [pi, fi, mo] = await Promise.all([a.pindo, a.field, o.photo || a.motif].map(load)); await document.fonts?.ready;
  const tile = (img, s, X, Y, w, h) => { const k = document.createElement("canvas"); k.width = k.height = s; k.getContext("2d").drawImage(img, 0, 0, s, s); x.fillStyle = x.createPattern(k, "repeat"); x.save(); x.translate(X, Y); x.fillRect(0, 0, w, h); x.restore(); };
  tile(pi, 108, 0, 0, W, H); x.fillStyle = a.c[3]; x.fillRect(100, 100, W - 200, H - 200); tile(fi, 140, 114, 114, W - 228, H - 228);
  x.save(); x.beginPath(); x.arc(W / 2, 470, 230, 0, 7); x.clip(); x.drawImage(mo, W / 2 - 230, 240, 460, 460); x.restore();
  const wrap = (s, size, w) => { x.font = `${size}px Rubik, sans-serif`; const words = /\s/.test(s) ? s.split(/\s+/) : s.length > 10 ? [...s] : [s], sp = /\s/.test(s) ? " " : "", L = [""]; for (const q of words) { const n = L[L.length - 1] ? L[L.length - 1] + sp + q : q; if (x.measureText(n).width > w && L[L.length - 1]) L.push(q); else L[L.length - 1] = n; } return L; };
  const block = (s, y, weight, max, w) => { let size = max, L; do { L = wrap(s, `${weight} ${size}`.replace(/^(\d+) (\d+)$/, "$2"), w); x.font = `${weight} ${size}px Rubik, sans-serif`; size -= 6; } while (size > 30 && (L.length > 3 || L.some((l) => x.measureText(l).width > w))); return { L, size: size + 6, y }; };
  x.textAlign = "center"; x.textBaseline = "middle"; const b = block(o.name, 0, 900, 120, 740), h = b.L.length * b.size * 1.12 + 60, top = 905 - h / 2;
  x.fillStyle = a.c[1]; x.fillRect(140, top - 8, W - 280, h + 16); x.fillStyle = "#fffaf0"; x.fillRect(148, top, W - 296, h); x.fillStyle = "#101312"; x.font = `900 ${b.size}px Rubik, sans-serif`; b.L.forEach((l, i) => x.fillText(l, W / 2, top + 30 + b.size * 1.12 * (i + .5)));
  const q = g.q ? block(g.q, 0, 600, 44, 700) : null; if (q) { const qh = q.L.length * q.size * 1.2 + 30; x.fillStyle = a.c[1]; x.fillRect(150, 1130 - qh / 2, W - 300, qh); x.fillStyle = "#fffaf0"; x.font = `600 ${q.size}px Rubik, sans-serif`; q.L.forEach((l, i) => x.fillText(l, W / 2, 1130 - qh / 2 + 15 + q.size * 1.2 * (i + .5))); }
  x.fillStyle = a.c[1]; x.fillRect(W / 2 - 130, H - 88, 260, 68); x.fillStyle = "#fffaf0"; x.font = "900 40px Rubik, sans-serif"; x.fillText("Chagua", W / 2, H - 53);
  return new Promise((r) => c.toBlob(r, "image/png"));
}

// ---- frame
function frame() {
  T = L[lang] || L.en; document.documentElement.lang = lang; $("#app").dir = lang === "ar" ? "rtl" : "ltr";
  $("#lang").innerHTML = Object.keys(L).map((k) => `<option value="${k}" ${k === lang ? "selected" : ""}>${L[k].name}</option>`).join(""); $("#lang").setAttribute("aria-label", T.lang);
  const b = $("#snd"); b.setAttribute("aria-label", T.snd); b.setAttribute("aria-pressed", sound); b.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4Z"/><path fill="none" stroke-linecap="round" d="${sound ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "m17 9 5 6M22 9l-5 6"}"/></svg>`;
}
$("#lang").onchange = (e) => { lang = e.target.value; store.set("lang", lang); frame(); if (S.sample) S = example(); home(); };
$("#snd").onclick = () => { sound = !sound; store.set("sound", sound); frame(); drum(); };
$("#logo").onclick = () => home();
frame(); if (S.sample) S = example(); home();
window.__chagua = { poster, get game() { return game; } };
if ("serviceWorker" in navigator && isSecureContext && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
