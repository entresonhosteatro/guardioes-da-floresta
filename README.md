# Guardiões da Floresta — servidor standalone

Backend do jogo sem Muse e sem banco de dados: **zero dependências**,
salas em memória. Vários grupos jogam ao mesmo tempo, cada sala isolada
pelo código (5 caracteres) + senha do anfitrião, de **2 a 6 jogadores**.
A lógica é a mesma do `actions.ts` original (todas as 16 actions);
só a persistência virou memória e a validação virou checagem manual.

> As salas vivem na memória do processo: reiniciar o servidor apaga as
> salas em andamento. Sala sem nenhum acesso pelo tempo de
> `ROOM_TTL_HOURS` (padrão 6h) também é apagada.

## Como rodar

Requer Node ≥ 22.18 (type-stripping nativo de `.ts`) **ou** Bun.
Não precisa `npm install` — não há dependências.

```bash
npm start            # node server.ts
npm run start:bun    # bun run server.ts
npm test             # teste de integração (dois clientes + 2ª sala isolada)
```

Variáveis de ambiente:

| Variável         | Padrão    | Uso                                            |
| ---------------- | --------- | ---------------------------------------------- |
| `PORT`           | `3000`    | Porta HTTP                                     |
| `HOST`           | `0.0.0.0` | Interface                                      |
| `CORS_ORIGIN`    | `*`       | Origem liberada no CORS (trave em produção)    |
| `ROOM_TTL_HOURS` | `6`       | Horas sem acesso até a sala ser apagada        |

## Endpoints

### `GET /health`

```json
{ "ok": true, "service": "guardioes-da-floresta", "rooms": 2,
  "actions": ["createRoom", "..."], "uptimeSeconds": 123 }
```

### `POST /actions`

Corpo: `{ "action": "...", "args": { ... } }`.
Sucesso: o resultado da action direto em JSON (200).
Erro de regra/validação: `{ "error": "mensagem em português" }` (400).
CORS liberado (`OPTIONS` responde 204).

```bash
curl -X POST http://localhost:3000/actions \
  -H 'Content-Type: application/json' \
  -d '{"action":"createRoom","args":{"name":"Ana","character":"sofia","password":"segredo","mode":"completo"}}'
```

No cliente:

```js
async function call(action, args) {
  const res = await fetch(`${API}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
```

## Actions (mesmos nomes e argumentos do original)

| Action              | Args                                                        |
| ------------------- | ----------------------------------------------------------- |
| `createRoom`        | `name, character, password, mode?` (`completo`/`rapido`)    |
| `joinRoom`          | `code, password, name, character, reconnectCode?`           |
| `getRoom`           | `code, token`                                               |
| `setMode`           | `code, token, mode` (anfitrião, lobby)                      |
| `kickPlayer`        | `code, token, playerId` (anfitrião, lobby)                  |
| `leaveRoom`         | `code, token` (lobby) → `{ ok: true }`                      |
| `startGame`         | `code, token` (anfitrião, 2–6 jogadores)                    |
| `rollInitial`       | `code, token`                                               |
| `rollDice`          | `code, token`                                               |
| `answerCard`        | `code, token, choice` (0–3)                                 |
| `ackPending`        | `code, token`                                               |
| `expirePending`     | `code, token`                                               |
| `useHelp`           | `code, token, handIndex`                                    |
| `useBonus`          | `code, token, handIndex`                                    |
| `resetReconnectCode`| `code, token, playerId` (anfitrião)                         |
| `restartGame`       | `code, token` (anfitrião)                                   |

Quase todas retornam `{ room, playerId, token, reconnectCode }`, onde
`room` é a visão pública (sem baralhos, respostas certas nem cartas dos
outros). `token` e `reconnectCode` só vêm preenchidos ao criar/entrar:
guarde os dois no aparelho do jogador. Para voltar a uma sala, o jogador
entra com código + senha + mesmo nome + **código pessoal de reconexão**
(a senha compartilhada sozinha não assume o lugar de ninguém). Senha,
token e código pessoal são guardados só como hash SHA-256.

Actions da mesma sala são serializadas numa fila (duas jogadas
simultâneas não se atropelam); salas diferentes rodam em paralelo.

## Arquivos

- `server.ts` — HTTP, CORS, `/health`, `POST /actions`
- `game.ts` — regras, salas em memória, as 16 actions
- `game-data.ts` — casas, missões, mímicas, acontecimentos, ajudas, bônus
- `test.mjs` — integração: dois clientes, segunda sala isolada, partida
