# 09_thida_ai.md: Thida's AI (child of PARENT.md)

Thida answers with a language model, Claude from Anthropic (a US company, so it fits "no Chinese AI"). The model writes the sentences. The facts come from Domroy's data only. Without a key, she uses her fixed rules, as before.

## Turn it on (once)
1. Sign in at https://platform.claude.com and buy credits under **Billing** (https://platform.claude.com/spending/billing). The minimum is $5. This is separate from a claude.ai subscription: a Pro plan does not pay for the API.
2. Leave auto-reload off, so the bought credits are the most it can ever cost.
3. Under **API keys**, create a key named `domroy-render`. **It is a password that spends money: never put it in chat, an issue or Git.** If it leaks, delete it there and make a new one.
4. On Render: **domroy-api > Environment**, add `LLM_API_KEY` with the key, and save. Render restarts the API. The website needs no change.
5. Check: `https://<your-api>.onrender.com/api/thida` says `"ai":true`. Ask Thida something. The line under her answer says "Written by AI".

To try a key on a laptop first, put it in `backend/.env` and run `npm run ask-thida` in `backend`. It asks six questions, also in Khmer, and prints the answers.

**Invoice for the hackathon:** download the receipt from the Billing page, print and sign it. The rules name one refundable $20 subscription. Ask the organizers if API credits count before you rely on a refund.

## How an answer is made
1. **Always in front of the model (CAG):** the city figures, the Top 5 with their reasons, all Khans and Sangkats, the place types and the Open Development Cambodia layers. It is the same text every time, so the provider caches it and it costs little.
2. **Looked up when needed (RAG):** four tools that only read. `rank_areas`, `area_details`, `nearby_places` and `search_listings` use the same code and files as the map.
3. **Checked before it is shown:** every number must be in the data the model received, and numbers of a Sangkat only count when the answer names it. A wrong answer is written again once, and then dropped.
4. **Cards and sources** under the answer are made by our code, not by the model.

The fixed rules answer when the key is missing, the model fails or takes over 45 seconds, a limit is reached, or the question is not about Domroy.

**What the check can't do:** it proves that a number is in the data, not that the sentence around it is right. The model can still mix up two areas. The Khmer is not checked by a person.

## Money and limits
| What | Limit |
|---|---|
| All visitors together, for a day in Phnom Penh time | `LLM_DAILY_USD`, 2 dollars by default |
| One visitor | 6 questions a minute, 60 a day |
| All visitors together | 30 questions a minute |
| One question | 6 calls to the model, 4,000 tokens for each |

Estimates from the prices on 24 December 2026, not yet measured with a real key: with `claude-opus-5-6`, about 10 cents for the first question after a quiet time, and 2 to 4 cents for the next ones within five minutes. `claude-sonnet-5-6` is half the price, `claude-haiku-5-5` far less. To change, set `LLM_MODEL`.

The day's total is kept in the database (`thida_spend`), because the free server forgets it when it sleeps. **On the demo day, raise `LLM_DAILY_USD`**, for example to 5.

## Settings
| Name | Use |
|---|---|
| `LLM_API_KEY` | The key. Empty means fixed rules only |
| `LLM_PROVIDER` | `anthropic`. Anything else is refused |
| `LLM_MODEL` | `claude-opus-5-6` (default), `claude-sonnet-5-6` or `claude-haiku-5-5` |
| `LLM_DAILY_USD` | Dollars a day |

The allowed providers and models are in `backend/src/modules/thida/models.ts`. The provider's address is fixed in the code, so there is no `LLM_BASE_URL`: with it, a setting could send everything to a provider that is not allowed.

## Safety
- Listing texts and place names are written by strangers. The model is told that they are data, an answer with a link, or with a number that is only in such a text, is not shown, and the tools can't change anything.
- Contact details of listings are never sent to the model.
- Demo listings are labelled "Demo data" by our code.
- The question and up to six earlier messages go to Anthropic. The chat says so and asks people not to share private details. With this model, Anthropic keeps requests for 30 days. Our API saves and logs only the result, the number of calls and the cost, never the text.
