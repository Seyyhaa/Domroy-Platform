# 09_thida_ai.md: Thida's AI (child of PARENT.md)

Thida answers with a language model. The model writes the sentences. The facts come from Domroy's data only. Without a key, she uses her fixed rules, as before.

By default the model is **Gemini 3.5 Flash-Lite from Google, on the free tier**. Google is a US company, so it fits "no Chinese AI". Claude from Anthropic and DeepSeek are built in too, as paid choices.

**DeepSeek is a Chinese company.** It is the one exception to the rule: Seyha asked the organizers, and they allowed it (24 December 2026). Keep their answer in writing, in case a judge asks.

## Turn it on for free (once)
1. Open https://aistudio.google.com/apikey and sign in with a Google account of someone who is 18 or older. Cambodia is on Google's list of supported countries.
2. Accept the terms, and press **Create API key**. No bank card is needed. **Don't turn on billing for this project**: without billing it can't cost anything.
3. **The key is a password: never put it in chat, an issue or Git.** If it leaks, delete it on the same page and make a new one.
4. On Render: **domroy-api > Environment**, add one variable and save. Render restarts the API. The website needs no change.

   | Key | Value |
   |---|---|
   | `LLM_API_KEY` | the key from step 2 |

5. Check: `https://<your-api>.onrender.com/api/thida` says `"ai":true,"provider":"gemini"`. Ask Thida something. The line under her answer says "Written by AI".

To try the key on a laptop first, put it in `backend/.env` and run `npm run ask-thida` in `backend`. It asks six questions, also in Khmer, and prints the answers.

If the line "Written by AI" is missing, look at the log on Render. `API_KEY_INVALID` means a wrong key, and `RESOURCE_EXHAUSTED` means that the free tier is used up for now.

## What free means
- **It runs out.** Google shows the real limits of your project at https://aistudio.google.com/rate-limit. Other people's readings from September and October 2026 say 15 requests a minute and 500 a day for Flash-Lite. A question needs about 2 requests, so expect roughly 250 questions a day. After that, the fixed rules answer. The day starts again at midnight in California, which is 15:00 in Phnom Penh (14:00 in summer).
- **Google may read it.** On the free tier, Google uses questions and answers to improve its products, and people may read them. The chat tells visitors this. The rest is open data and public listings.
- **Google's terms:** no visitors under 18, and no visitors from the EU, UK or Switzerland on the free tier. That is fine for the demo. Before a real launch, use a paid plan.
- **No invoice.** The hackathon asks for a signed AI invoice. A free key has none, so use the invoice of the AI subscription the team pays for, or ask the organizers.

## How an answer is made
1. **Always in front of the model (CAG):** the city figures, the Top 5 with their reasons, all Khans and Sangkats, the place types and the Open Development Cambodia layers.
2. **Looked up when needed (RAG):** four tools that only read. `rank_areas`, `area_details`, `nearby_places` and `search_listings` use the same code and files as the map.
3. **Checked before it is shown:** every number must be in the data the model received, and numbers of a Sangkat only count when the answer names it. A wrong answer is written again once, and then dropped.
4. **Cards and sources** under the answer are made by our code, not by the model.

The fixed rules answer when the key is missing, the model fails or takes over 45 seconds, a limit is reached, or the question is not about Domroy.

**What the check can't do:** it proves that a number is in the data, not that the sentence around it is right. The model can still mix up two areas, and a small free model does so more easily. The Khmer is not checked by a person.

## Limits in our API
- One person: 6 questions a minute, 60 a day. Bots can't ask: `12_security.md`
- All visitors together: 30 questions a minute
- One question: 6 calls to the model, 4,000 tokens for each

## Settings
| Name | Use |
|---|---|
| `LLM_API_KEY` | The key. Empty means fixed rules only |
| `LLM_PROVIDER` | `gemini` (default), `deepseek` or `anthropic`. Anything else is refused |
| `LLM_MODEL` | For Gemini: `gemini-3.5-flash-lite` (default) or `gemini-3.8-flash` (better, but only about 20 free requests a day). For Claude: `claude-opus-5-6` (default), `claude-sonnet-5-6` or `claude-haiku-5-5`. For DeepSeek: `deepseek-flash` (default) or `deepseek-v4-pro` (about four times the price) |
| `LLM_DAILY_USD` | Only for Claude and DeepSeek: dollars a day for all visitors, 2 by default |

The allowed providers and models are in `backend/src/modules/thida/models.ts`. The addresses are fixed in the code, so there is no `LLM_BASE_URL`: with it, a setting could send everything to a provider that is not allowed.

## Changing to DeepSeek (paid)
1. Add credit at https://platform.deepseek.com/top_up. Without credit every question fails, and the fixed rules answer.
2. Create a key at https://platform.deepseek.com/api_keys.
3. Set `LLM_PROVIDER` to `deepseek` and `LLM_API_KEY` to the new key. On the EC2 server, both go in `~/domroy/.env`, see `11_aws_ec2.md`.
4. Check: `/api/thida` says `"provider":"deepseek"`. In the log, `WRONG_KEY` means a wrong key and `NO_CREDIT` means that the credit is used up.

Questions and earlier messages go to DeepSeek in China. The chat does not name DeepSeek: it only says "Thida is your AI assistant." The day's total is kept in `thida_spend`, counted with the prices of the busy hours.

## Changing to Claude later (paid)
1. Buy credits at https://platform.claude.com/spending/billing. The minimum is $5, and a claude.ai subscription does not pay for it. Leave auto-reload off. The receipt is on the same page.
2. Create a key there. On Render, set `LLM_PROVIDER` to `anthropic` and `LLM_API_KEY` to the new key.
3. Estimated cost with `claude-opus-5-6`: about 10 cents for the first question after a quiet time, and 2 to 4 cents for the next ones within five minutes. The day's total is kept in the database (`thida_spend`), because the free server forgets it when it sleeps.

With this model, Anthropic keeps requests for 30 days.

## Safety
- Listing texts and place names are written by strangers. The model is told that they are data, an answer with a link, or with a number that is only in such a text, is not shown, and the tools can't change anything.
- Contact details of listings are never sent to the model.
- Demo listings are labelled "Demo data" by our code.
- The question and up to six earlier messages go to the provider. Our API saves and logs only the result, the number of calls and the cost, never the text.
