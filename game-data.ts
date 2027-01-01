// Guardiões da Floresta — dados do jogo impresso (regras.md + cartas premium),
// adaptados para o online: Missão e Mímica viram pergunta com 4 opções (A-D).

export const CHARACTERS = [
  { id: "sofia", name: "Sofia" },
  { id: "tellus", name: "Tellus" },
  { id: "joao", name: "João" },
  { id: "tico", name: "Tico" },
  { id: "sr-sabio", name: "Sr. Sábio" },
  { id: "rainha-dravena", name: "Rainha Dravena" },
  { id: "fada-luna", name: "Fada Luna" },
  { id: "duende-bento", name: "Duende Bento" },
  { id: "rei", name: "Rei" },
] as const;

export type CharacterId = (typeof CHARACTERS)[number]["id"];
export const CHARACTER_IDS = CHARACTERS.map((c) => c.id) as unknown as [
  CharacterId,
  ...CharacterId[],
];
export const characterName = (id: string) =>
  CHARACTERS.find((c) => c.id === id)?.name ?? id;

// ---- As 98 casas (regras.md) ----
export type SquareType =
  | "inicio"
  | "boa"
  | "ruim"
  | "missao"
  | "acontecimento"
  | "ajuda"
  | "descanso"
  | "arvore";

export interface Square {
  type: SquareType;
  label: string;
  seeds?: number;
  move?: number;
  giveFriend?: boolean;
}

const boa = (label: string, seeds = 0, move = 0): Square => ({
  type: "boa",
  label,
  seeds,
  move,
});
const ruim = (label: string, seeds = 0, move = 0): Square => ({
  type: "ruim",
  label,
  seeds,
  move,
});
const missao = (): Square => ({ type: "missao", label: "Missão do Guardião" });
const acontecimento = (): Square => ({
  type: "acontecimento",
  label: "Acontecimento da Floresta",
});
const ajuda = (): Square => ({ type: "ajuda", label: "Ajuda de Personagem" });
const descanso = (label: string): Square => ({ type: "descanso", label });

export const SQUARES: Square[] = [
  { type: "inicio", label: "Início — Clareira da Sofia" }, // 1
  boa("Plantou uma muda", 2), // 2
  boa("Regou as flores", 0, 2), // 3
  missao(), // 4
  ruim("Lixo no riacho", 0, -2), // 5
  acontecimento(), // 6
  boa("Alimentou pássaros", 1), // 7
  ajuda(), // 8
  ruim("Quebrou um galho", -1), // 9
  boa("Reciclou o lixo", 2), // 10
  missao(), // 11
  descanso("Descanso — sombra da figueira"), // 12
  boa("Riacho limpo", 0, 3), // 13
  ruim("Torneira aberta", 0, -3), // 14
  acontecimento(), // 15
  boa("Protegeu um ninho", 2), // 16
  ajuda(), // 17
  ruim("Pisou nas mudinhas", 0, -2), // 18
  missao(), // 19
  boa("Colheu só o necessário", 1, 1), // 20
  ruim("Fogueira sem cuidado", -2), // 21
  acontecimento(), // 22
  boa("Flores para abelhas", 2), // 23
  ajuda(), // 24
  descanso("Descanso — noite dos vagalumes"), // 25
  ruim("Caçou um animalzinho", 0, -3), // 26
  missao(), // 27
  boa("Horta da escola", 2), // 28
  acontecimento(), // 29
  ruim("Desperdiçou comida", -1), // 30
  ajuda(), // 31
  boa("Abraçou árvore velha", 0, 2), // 32
  missao(), // 33
  ruim("Plástico na mata", 0, -4), // 34
  acontecimento(), // 35
  boa("Fez compostagem", 2), // 36
  ajuda(), // 37
  ruim("Arrancou flores raras", -2), // 38
  missao(), // 39
  { type: "boa", label: "Ensinou um amigo", seeds: 1, giveFriend: true }, // 40
  acontecimento(), // 41
  descanso("Descanso — chuva boa"), // 42
  ruim("Cortou sem replantar", 0, -4), // 43
  missao(), // 44
  boa("Plantou com a família", 3), // 45
  ajuda(), // 46
  boa("Vento bom", 0, 2), // 47
  acontecimento(), // 48
  ruim("Queimada na mata", -3), // 49
  missao(), // 50
  boa("Protegeu a nascente", 3), // 51
  ajuda(), // 52
  ruim("Poluiu o rio", 0, -4), // 53
  boa("Mutirão de limpeza", 2, 1), // 54
  acontecimento(), // 55
  descanso("Descanso — rede na mata"), // 56
  missao(), // 57
  boa("Cata-vento da colina", 0, 3), // 58
  ruim("Desmatou a encosta", 0, -5), // 59
  ajuda(), // 60
  acontecimento(), // 61
  boa("Sementes nativas", 3), // 62
  missao(), // 63
  ruim("Caça ilegal", -3), // 64
  boa("Corredor verde", 0, 3), // 65
  ajuda(), // 66
  acontecimento(), // 67
  ruim("Lixo na trilha", 0, -4), // 68
  missao(), // 69
  descanso("Descanso — mirante do vento"), // 70
  boa("Guardião mirim", 3), // 71
  acontecimento(), // 72
  ruim("Incêndio provocado", 0, -6), // 73
  ajuda(), // 74
  missao(), // 75
  boa("Reflorestou a clareira", 4), // 76
  ruim("Veneno no solo", -3), // 77
  acontecimento(), // 78
  boa("Protegeu a fauna", 3, 1), // 79
  ajuda(), // 80
  missao(), // 81
  ruim("Derrubou árvore-mãe", 0, -6), // 82
  boa("Rio restaurado", 0, 4), // 83
  descanso("Descanso — clareira da lua"), // 84
  acontecimento(), // 85
  missao(), // 86
  boa("Plantio coletivo", 4), // 87
  ajuda(), // 88
  ruim("Esqueceu a promessa", 0, -5), // 89
  boa("Sinal do Guardião", 3), // 90
  acontecimento(), // 91
  missao(), // 92
  boa("Água cristalina", 0, 3), // 93
  ajuda(), // 94
  ruim("Tempestade de lixo", 0, -5), // 95
  boa("Última muda", 4), // 96
  boa("Coração da floresta", 3), // 97
  { type: "arvore", label: "Árvore Mágica — plante as sementes!" }, // 98
];

// ---- Missões (48): título/recompensa/personagem das cartas impressas;
// a ação presencial vira pergunta com 4 opções (a primeira é a certa;
// o servidor embaralha antes de mostrar). ----
export interface Mission {
  title: string;
  reward: number;
  character: CharacterId;
  question: string;
  options: [string, string, string, string];
}

export const MISSIONS: Mission[] = [
  { title: "Canto do Passarinho", reward: 2, character: "sofia", question: "Quem canta de manhã anunciando o dia na floresta?", options: ["O passarinho", "O sapo", "A tartaruga", "O caranguejo"] },
  { title: "Plante e Regue", reward: 2, character: "tellus", question: "Depois de plantar uma semente, o que ela mais precisa para nascer?", options: ["Água e luz do sol", "Gelo", "Areia seca", "Escuro total"] },
  { title: "Amigos da Floresta", reward: 2, character: "joao", question: "Qual destes animais vive na floresta brasileira?", options: ["A onça-pintada", "O pinguim", "O urso polar", "O camelo"] },
  { title: "Som da Chuva", reward: 1, character: "fada-luna", question: "A chuva cai das nuvens. De onde vem a água das nuvens?", options: ["Da evaporação de rios e mares", "Das pedras", "Das árvores de plástico", "Do vento seco"] },
  { title: "Sinal do Guardião", reward: 1, character: "sofia", question: "Qual é a promessa de um Guardião da Floresta?", options: ["Cuidar da natureza", "Cortar todas as árvores", "Jogar lixo no rio", "Caçar animais"] },
  { title: "Dons da Árvore", reward: 2, character: "tellus", question: "O que uma árvore nos dá?", options: ["Sombra, frutos e ar puro", "Plástico", "Gasolina", "Vidro"] },
  { title: "Voo da Abelha", reward: 2, character: "fada-luna", question: "O que a abelha recolhe das flores?", options: ["Néctar e pólen", "Areia", "Folhas secas", "Pedrinhas"] },
  { title: "Boa Ação", reward: 2, character: "joao", question: "Qual é uma boa ação pela natureza?", options: ["Plantar uma muda", "Queimar a mata", "Desperdiçar água", "Arrancar flores raras"] },
  { title: "Separe o Lixo", reward: 1, character: "duende-bento", question: "Onde vai a garrafa de plástico usada?", options: ["Na coleta seletiva de plástico", "No rio", "Enterrada na mata", "Queimada na fogueira"] },
  { title: "Nozes do Tico", reward: 2, character: "tico", question: "O Tico é um esquilo. O que os esquilos guardam para comer depois?", options: ["Nozes e sementes", "Peixes", "Flores de plástico", "Pedras"] },
  { title: "Frutas da Árvore", reward: 1, character: "duende-bento", question: "Qual destas frutas nasce em árvore?", options: ["A manga", "A batata", "A cenoura", "A cebola"] },
  { title: "Vento nas Folhas", reward: 1, character: "tellus", question: "O que faz as folhas balançarem no alto da árvore?", options: ["O vento", "A chuva de pedra", "O gelo", "A areia"] },
  { title: "Pulo do Sapo", reward: 2, character: "tico", question: "Onde o sapo gosta de viver?", options: ["Perto da água, no riacho", "No deserto seco", "No alto da montanha gelada", "Dentro de uma caixa"] },
  { title: "Economize Água", reward: 2, character: "sofia", question: "Como economizar água em casa?", options: ["Fechar a torneira ao escovar os dentes", "Deixar a torneira aberta", "Lavar a calçada todo dia", "Tomar banho de uma hora"] },
  { title: "Abraço na Árvore", reward: 1, character: "tellus", question: "Por que as árvores são importantes para respirarmos?", options: ["Elas purificam o ar", "Elas fazem barulho", "Elas esquentam a cidade", "Elas secam os rios"] },
  { title: "Música da Natureza", reward: 2, character: "fada-luna", question: "Qual destes é um som da natureza?", options: ["O canto dos pássaros", "A buzina do carro", "A sirene", "O alarme"] },
  { title: "Cores da Floresta", reward: 1, character: "sofia", question: "Qual cor você mais vê numa floresta?", options: ["Verde", "Cinza de fumaça", "Preto de asfalto", "Branco de neve"] },
  { title: "Borboleta Livre", reward: 2, character: "fada-luna", question: "Antes de virar borboleta, ela era uma...", options: ["Lagarta", "Abelha", "Formiga", "Aranha"] },
  { title: "Colheita Cuidadosa", reward: 2, character: "duende-bento", question: "Ao colher frutas, o que devemos evitar?", options: ["Quebrar os galhos da árvore", "Pedir licença à árvore", "Colher só o necessário", "Dividir com os bichos"] },
  { title: "Garrafa Usada", reward: 2, character: "joao", question: "O que fazer com uma garrafa plástica usada?", options: ["Reciclar ou reutilizar", "Jogar no rio", "Enterrar na praia", "Queimar no quintal"] },
  { title: "Voo da Luna", reward: 2, character: "fada-luna", question: "A Fada Luna voa com suas asas de folha. Qual bicho de verdade tem asas coloridas?", options: ["A borboleta", "O sapo", "A tartaruga", "O caracol"] },
  { title: "Abelhas Amigas", reward: 2, character: "sr-sabio", question: "Por que as abelhas são importantes?", options: ["Elas polinizam as flores", "Elas cortam árvores", "Elas secam os rios", "Elas espantam a chuva"] },
  { title: "Som do Riacho", reward: 1, character: "joao", question: "O riacho corre entre as pedras e vai parar onde?", options: ["Num rio maior", "No céu", "Dentro da montanha para sempre", "Numa caixa d'água"] },
  { title: "Respiro da Floresta", reward: 1, character: "tellus", question: "Respirar fundo perto das árvores faz bem porque o ar ali é...", options: ["Mais puro", "Cheio de fumaça", "Muito seco", "Gelado demais"] },
  { title: "Guardião da Nascente", reward: 2, character: "tellus", question: "Como proteger a nascente de um rio?", options: ["Manter árvores ao redor dela", "Jogar lixo nela", "Cortar a mata da margem", "Despejar óleo"] },
  { title: "Desenho no Ar", reward: 1, character: "sofia", question: "Qual parte da árvore fica escondida debaixo da terra?", options: ["As raízes", "As flores", "Os frutos", "As folhas"] },
  { title: "Pegadas na Trilha", reward: 1, character: "joao", question: "Ao andar na trilha, devemos cuidar para não pisar...", options: ["Nas mudinhas que estão nascendo", "Nas pedras grandes", "Na terra batida", "Nas folhas secas do caminho"] },
  { title: "Casa do Passarinho", reward: 2, character: "duende-bento", question: "Onde o passarinho faz seu ninho?", options: ["Nos galhos da árvore", "Debaixo da água", "Dentro da pedra", "No meio do rio"] },
  { title: "Folhas do Chão", reward: 2, character: "sr-sabio", question: "Por que a folha caída ajuda a terra?", options: ["Ela vira adubo para o solo", "Ela seca a terra", "Ela espanta a chuva", "Ela vira pedra"] },
  { title: "Regador Cheio", reward: 1, character: "joao", question: "Qual é o melhor horário para regar as plantas?", options: ["De manhãzinha ou no fim da tarde", "Ao meio-dia no sol forte", "Nunca", "Só quando chove"] },
  { title: "Sombra Boa", reward: 1, character: "tico", question: "Quem descansa na sombra da árvore num dia quente?", options: ["Os bichos da floresta", "Os peixes do fundo do mar", "As pedras", "As nuvens"] },
  { title: "Mutirão Feliz", reward: 2, character: "sofia", question: "Um mutirão de limpeza serve para...", options: ["Recolher o lixo juntos", "Espalhar lixo", "Cortar árvores", "Assustar os animais"] },
  { title: "Semente Viajante", reward: 1, character: "fada-luna", question: "Como algumas sementes viajam para longe?", options: ["Voando com o vento", "Nadando no céu", "Rolando morro acima", "Dentro de carros"] },
  { title: "Rio Limpo", reward: 2, character: "sofia", question: "O que nunca pode ser jogado no rio?", options: ["Lixo e óleo", "Folhas que caem sozinhas", "Chuva", "Sombra das árvores"] },
  { title: "Horta em Casa", reward: 1, character: "duende-bento", question: "Qual destes alimentos nasce numa horta?", options: ["O tomate", "O chocolate", "O queijo", "O pão"] },
  { title: "Luz Apagada", reward: 2, character: "sr-sabio", question: "Como economizar energia em casa?", options: ["Apagar a luz ao sair do quarto", "Deixar tudo aceso", "Abrir a geladeira toda hora", "Ligar o ar com a janela aberta"] },
  { title: "Ninho Seguro", reward: 1, character: "fada-luna", question: "O que a mamãe passarinho guarda no ninho?", options: ["Seus ovinhos", "Pedras", "Nozes do Tico", "Folhas de plástico"] },
  { title: "Cheirinho de Chuva", reward: 1, character: "tellus", question: "Depois da chuva, a floresta fica com cheiro de...", options: ["Terra molhada", "Fumaça", "Gasolina", "Plástico queimado"] },
  { title: "Amigo Novo", reward: 2, character: "joao", question: "Qual animal da mata pula de galho em galho usando a cauda para se segurar?", options: ["O macaco", "O sapo", "A tartaruga", "O caranguejo"] },
  { title: "Ponte de Madeira", reward: 1, character: "duende-bento", question: "Para atravessar o riacho sem molhar os pés, usamos...", options: ["Uma ponte", "Um guarda-chuva", "Uma escada para o céu", "Um balão"] },
  { title: "Fruta Partilhada", reward: 2, character: "tico", question: "Dividir as frutas com os bichos é bom porque...", options: ["Todos se alimentam e espalham sementes", "Os bichos vão embora", "A árvore seca", "Ninguém come"] },
  { title: "Árvore Velha", reward: 2, character: "sr-sabio", question: "Uma árvore bem velha já viu muitas...", options: ["Estações do ano passarem", "Televisões", "Cidades de plástico", "Neves do deserto"] },
  { title: "Banho de Rio", reward: 1, character: "sofia", question: "Ao tomar banho de rio, devemos...", options: ["Não sujar a água", "Jogar sabão no rio", "Deixar lixo na margem", "Assustar os peixes"] },
  { title: "Jardim das Abelhas", reward: 2, character: "fada-luna", question: "O que atrai as abelhas para o jardim?", options: ["Flores coloridas com néctar", "Fumaça", "Barulho alto", "Lixo"] },
  { title: "Trilha sem Lixo", reward: 1, character: "joao", question: "Na trilha, o lixo que você fez deve ir...", options: ["Na mochila, até uma lixeira", "Debaixo da folha", "No riacho", "Enterrado"] },
  { title: "Canto da Manhã", reward: 2, character: "tico", question: "Ao amanhecer na floresta, quem acorda cantando?", options: ["Os pássaros", "Os morcegos", "As corujas da noite", "Os peixes"] },
  { title: "Muda no Copinho", reward: 2, character: "tellus", question: "Uma muda plantada num copinho reciclado precisa de...", options: ["Terra, água e luz", "Areia e gelo", "Escuro e seca", "Pedras apenas"] },
  { title: "Promessa Verde", reward: 2, character: "rainha-dravena", question: "Até a Rainha Dravena pode prometer cuidar da floresta. Qual promessa vale?", options: ["Reparar o que machucou a natureza", "Cortar a árvore-mãe", "Poluir o rio", "Caçar os animais"] },
];

// ---- Mímica Animal (24): animal secreto + dica de movimento das cartas.
// Online: o personagem anima a dica e os OUTROS jogadores escolhem A-D. ----
export type MimicAnim = "hop" | "fly" | "swim" | "slow" | "prowl" | "balance" | "wiggle" | "flap";

export interface Mimic {
  animal: string;
  hint: string;
  character: CharacterId;
  anim: MimicAnim;
}

export const MIMICS: Mimic[] = [
  { animal: "Sapo", hint: "Pule agachado, como quem vai até o riacho.", character: "tico", anim: "hop" },
  { animal: "Borboleta", hint: "Abra e feche os braços como asas, voando devagar.", character: "fada-luna", anim: "flap" },
  { animal: "Abelha", hint: "Voe em zigue-zague de flor em flor, sem fazer som.", character: "fada-luna", anim: "wiggle" },
  { animal: "Esquilo", hint: "Segure uma noz imaginária e roa rapidinho.", character: "tico", anim: "wiggle" },
  { animal: "Coruja", hint: "Vire a cabeça devagar e abra bem os olhos.", character: "sr-sabio", anim: "balance" },
  { animal: "Macaco", hint: "Balance os braços e coce a cabeça e a barriga.", character: "duende-bento", anim: "wiggle" },
  { animal: "Tartaruga", hint: "Ande bem devagar, recolhendo a cabeça no casco.", character: "tellus", anim: "slow" },
  { animal: "Peixe", hint: "Junte as mãos e nade ondulando o corpo.", character: "sofia", anim: "swim" },
  { animal: "Tucano", hint: "Mostre um bico enorme com os braços e pule no galho.", character: "joao", anim: "hop" },
  { animal: "Jaguatirica", hint: "Ande de quatro, bem silenciosa, pronta para pular.", character: "rainha-dravena", anim: "prowl" },
  { animal: "Preguiça", hint: "Mova-se em câmera lenta, pendurada num galho.", character: "tellus", anim: "slow" },
  { animal: "Capivara", hint: "Ande tranquila e mergulhe como quem entra no rio.", character: "sofia", anim: "swim" },
  { animal: "Arara", hint: "Abra asas coloridas e balance a cauda longa.", character: "sofia", anim: "flap" },
  { animal: "Anta", hint: "Ande pesada com trombinha farejando o chão.", character: "tellus", anim: "slow" },
  { animal: "Onça", hint: "Ande de quatro, abaixada e silenciosa.", character: "rainha-dravena", anim: "prowl" },
  { animal: "Quati", hint: "Fuce o chão com focinho comprido e cauda para cima.", character: "tico", anim: "wiggle" },
  { animal: "Sagui", hint: "Pule de galho em galho, bem pequenininho.", character: "duende-bento", anim: "hop" },
  { animal: "Garça", hint: "Fique numa perna só, pescando no rio.", character: "fada-luna", anim: "balance" },
  { animal: "Cervo", hint: "Mostre chifres grandes e corra elegante.", character: "rei", anim: "hop" },
  { animal: "Tamanduá", hint: "Ande com focinho comprido e língua de fora.", character: "tellus", anim: "prowl" },
  { animal: "Pato", hint: "Ande balançando e mergulhe a cabeça.", character: "joao", anim: "wiggle" },
  { animal: "Cobra", hint: "Deslize pelo chão ondulando o corpo.", character: "rainha-dravena", anim: "swim" },
  { animal: "Caranguejo", hint: "Ande de lado abrindo e fechando as garras.", character: "tico", anim: "wiggle" },
  { animal: "Morcego", hint: "Voe de cabeça para baixo e durma pendurado.", character: "sr-sabio", anim: "flap" },
];

// ---- Acontecimentos (36) ----
export interface GameEvent {
  title: string;
  text: string;
  character: CharacterId;
  seeds?: number;
  move?: number;
  seedsAll?: number;
  moveAll?: number;
  drawHelp?: boolean;
  skipOne?: boolean;
  /** @deprecated nome antigo, aceito por compatibilidade */
  skipSix?: boolean;
}

export const EVENTS: GameEvent[] = [
  { title: "Chuva Boa", text: "Chuva boa na floresta! Todos ganham 1 semente.", character: "fada-luna", seedsAll: 1 },
  { title: "Guia Passarinho", text: "Um passarinho te guiou: avance 3 casas.", character: "sofia", move: 3 },
  { title: "Vento Forte", text: "Vento forte derrubou folhas: volte 2 casas.", character: "duende-bento", move: -2 },
  { title: "Luz dos Vagalumes", text: "Os vagalumes iluminaram o caminho: avance 2 casas.", character: "fada-luna", move: 2 },
  { title: "Sementes no Chão", text: "Você achou sementes no chão: ganhe 2.", character: "tico", seeds: 2 },
  { title: "Trilha Escorregadia", text: "Trilha escorregadia depois da chuva: volte 1 casa.", character: "joao", move: -1 },
  { title: "Flores Novas", text: "Uma abelha te mostrou flores novas: ganhe 1 semente.", character: "fada-luna", seeds: 1 },
  { title: "Lixo Recolhido", text: "Alguém deixou lixo na trilha. Você recolheu: ganhe 2 sementes.", character: "joao", seeds: 2 },
  { title: "Rio Baixo", text: "O rio baixou. Ajude regando: devolva 1 semente, avance 2.", character: "tellus", seeds: -1, move: 2 },
  { title: "Barulho na Mata", text: "Barulho espantou os animais: na próxima vez, tirar 1 não joga de novo.", character: "tico", skipOne: true },
  { title: "Arco-Íris", text: "Sol depois da chuva e arco-íris: todos avançam 1 casa.", character: "fada-luna", moveAll: 1 },
  { title: "Muda Nova", text: "Uma muda nasceu onde você passou: ganhe 2 sementes.", character: "tellus", seeds: 2 },
  { title: "Perdido na Mata", text: "Você se perdeu entre as árvores: volte 3 casas.", character: "duende-bento", move: -3 },
  { title: "Conselho do Sábio", text: "O Sr. Sábio te deu um conselho: compre 1 carta Ajuda.", character: "sr-sabio", drawHelp: true },
  { title: "Formigas na Trilha", text: "Formigas carregando folhas bloquearam a trilha: volte 1 casa.", character: "tico", move: -1 },
  { title: "Festa das Flores", text: "Festa das flores na clareira: todos ganham 1 semente.", character: "sofia", seedsAll: 1 },
  { title: "Ninho Protegido", text: "Você protegeu um ninho do vento: avance 2 casas.", character: "joao", move: 2 },
  { title: "Seca na Floresta", text: "Seca na floresta: todos devolvem 1 semente para regar as mudas.", character: "rainha-dravena", seedsAll: -1 },
  { title: "Brisa da Colina", text: "A brisa empurrou seu chapéu: avance 2 casas.", character: "duende-bento", move: 2 },
  { title: "Chuva de Sementes", text: "Sementes caíram do alto: ganhe 3.", character: "tellus", seeds: 3 },
  { title: "Galho no Caminho", text: "Um galho caiu na trilha: volte 2 casas.", character: "joao", move: -2 },
  { title: "Borboletas Guias", text: "Borboletas mostraram atalho: avance 3 casas.", character: "fada-luna", move: 3 },
  { title: "Fonte Cristalina", text: "Você bebeu da fonte limpa: ganhe 2 sementes.", character: "sofia", seeds: 2 },
  { title: "Lama na Bota", text: "Sua bota atolou na lama: volte 1 casa.", character: "tico", move: -1 },
  { title: "Coro dos Pássaros", text: "Os pássaros cantaram para você: todos ganham 1.", character: "sofia", seedsAll: 1 },
  { title: "Fumaça Longe", text: "Fumaça longe assustou os bichos: devolva 1 semente.", character: "rainha-dravena", seeds: -1 },
  { title: "Ponte Nova", text: "A ponte foi consertada: avance 2 casas.", character: "duende-bento", move: 2 },
  { title: "Nozes Escondidas", text: "O Tico achou nozes escondidas: ganhe 2.", character: "tico", seeds: 2 },
  { title: "Vento nas Copas", text: "O vento balançou as copas: todos avançam 1.", character: "tellus", moveAll: 1 },
  { title: "Armadilha Desfeita", text: "Você desfez uma armadilha: ganhe 3 sementes.", character: "joao", seeds: 3 },
  { title: "Rio Cheio", text: "O rio encheu e fechou a passagem: volte 3 casas.", character: "sofia", move: -3 },
  { title: "Luar na Clareira", text: "O luar iluminou a clareira: compre 1 carta Ajuda.", character: "sr-sabio", drawHelp: true },
  { title: "Abelhas Trabalhando", text: "As abelhas polinizaram tudo: todos ganham 1.", character: "fada-luna", seedsAll: 1 },
  { title: "Pedra Rolou", text: "Uma pedra rolou para a trilha: volte 2 casas.", character: "duende-bento", move: -2 },
  { title: "Mudas do Mutirão", text: "O mutirão plantou mudas: ganhe 2 sementes.", character: "tellus", seeds: 2 },
  { title: "Festa dos Vagalumes", text: "Vagalumes dançaram ao redor: avance 2 e ganhe 1.", character: "fada-luna", move: 2, seeds: 1 },
];

// ---- Ajuda de Personagem (27 = 9 poderes x2 + 9 variantes) ----
export interface HelpCard {
  character: CharacterId;
  text: string;
  move?: number;
  moveAll?: number;
  seeds?: number;
  seedsAll?: number;
  reroll?: boolean;
  shield?: boolean;
  swapAhead?: boolean;
  drawMission?: boolean;
  giveAndGain?: boolean;
}

const HELP_BASE: HelpCard[] = [
  { character: "sofia", text: "Avance 2 casas com coragem.", move: 2 },
  { character: "tellus", text: "Ganhe 2 Sementes de Cristal.", seeds: 2 },
  { character: "joao", text: "Role o dado de novo nesta vez.", reroll: true },
  { character: "tico", text: "Pegue 1 semente de cada jogador? Não! Ganhe 2 da Fonte.", seeds: 2 },
  { character: "sr-sabio", text: "Anule a próxima casa marrom: não volte nem devolva.", shield: true },
  { character: "rainha-dravena", text: "Repare um erro: avance 3 casas.", move: 3 },
  { character: "fada-luna", text: "Voe por cima do perigo: avance 4 casas.", move: 4 },
  { character: "duende-bento", text: "Troque de lugar com o jogador à sua frente.", swapAhead: true },
  { character: "rei", text: "Todos ganham 1 semente. Você ganha 2.", seeds: 2, seedsAll: 1 },
];

const HELP_VARIANTS: HelpCard[] = [
  { character: "sofia", text: "Coragem da Sofia: ganhe 2 sementes.", seeds: 2 },
  { character: "tellus", text: "Raízes firmes: anule voltar casas uma vez.", shield: true },
  { character: "joao", text: "Curiosidade do João: compre 1 carta Missão.", drawMission: true },
  { character: "tico", text: "Estoque do Tico: ganhe 3 sementes.", seeds: 3 },
  { character: "sr-sabio", text: "Sabedoria antiga: avance 2 casas.", move: 2 },
  { character: "rainha-dravena", text: "Reparação: dê 1 semente a um amigo e ganhe 2.", giveAndGain: true },
  { character: "fada-luna", text: "Pó de vagalume: todos avançam 1 casa.", moveAll: 1 },
  { character: "duende-bento", text: "Travessura boa: avance 3 casas.", move: 3 },
  { character: "rei", text: "Decreto verde: ganhe 2 sementes e avance 1.", seeds: 2, move: 1 },
];

export const HELPS: HelpCard[] = [
  ...HELP_BASE.flatMap((h) => [h, h]),
  ...HELP_VARIANTS,
];

// ---- Bônus do Guardião (9 vantagens douradas x3) ----
export interface BonusCard {
  id: string;
  name: string;
  text: string;
  character: CharacterId;
}

export const BONUSES: BonusCard[] = [
  { id: "passo-vagalume", name: "Passo de Vagalume", text: "Avance 3 casas (sem entrar na Árvore).", character: "fada-luna" },
  { id: "bolso-sementes", name: "Bolso de Sementes", text: "Ganhe 3 Sementes de Cristal.", character: "tico" },
  { id: "escudo-folha", name: "Escudo de Folha", text: "Anule o próximo retrocesso de casa marrom.", character: "tellus" },
  { id: "dado-sorte", name: "Dado da Sorte", text: "Nesta jogada, role 2 dados e fique com o maior.", character: "duende-bento" },
  { id: "missao-dourada", name: "Missão Dourada", text: "Sua próxima Missão cumprida vale o dobro de sementes.", character: "sofia" },
  { id: "vento-costas", name: "Vento nas Costas", text: "+2 no seu próximo dado.", character: "joao" },
  { id: "ponte-raizes", name: "Ponte de Raízes", text: "Avance até a próxima casa verde (no máximo 6).", character: "tellus" },
  { id: "coracao-floresta", name: "Coração da Floresta", text: "Todos ganham 1 semente; você ganha 2.", character: "rei" },
  { id: "segunda-chance", name: "Segunda Chance", text: "Compre 1 carta Ajuda e 1 carta Missão.", character: "sr-sabio" },
];
