import { aiErrorText, googleRequest, googleText, openaiRequest, openaiText, type AiCall, type AiProvider, type HttpRequest } from './providers';

/*
 * Ruft den gewählten KI-Anbieter direkt aus dem Browser auf (#1053) und gibt den JSON-Text der Antwort zurück. Anthropic über das
 * offizielle SDK (nur bei Gebrauch nachgeladen), Google und OpenAI über ihre HTTP-Schnittstellen. Fehler kommen als `Error` mit
 * deutschem Text.
 */

async function viaFetch(provider: AiProvider, request: HttpRequest, read: (data: unknown) => string | null, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body, signal });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new Error(aiErrorText(undefined, provider));
  }
  if (!response.ok) throw new Error(aiErrorText(response.status));
  const text = read(await response.json().catch(() => null));
  if (!text) throw new Error('Die KI hat keine Karten geliefert (vielleicht abgelehnt). Thema umformulieren und noch einmal versuchen.');
  return text;
}

async function viaAnthropic(call: AiCall, signal?: AbortSignal): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // Der Schlüssel gehört der Lehrkraft und bleibt auf ihrem Gerät; deshalb ist der Aufruf aus dem Browser hier gewollt.
  const client = new Anthropic({ apiKey: call.key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  let message: Awaited<ReturnType<typeof client.messages.create>>;
  try {
    message = await client.messages.create(
      {
        model: call.model,
        max_tokens: 16000,
        system: call.system,
        messages: [
          {
            role: 'user',
            content: call.image ? [{ type: 'image', source: { type: 'base64', media_type: call.image.mediaType, data: call.image.data } }, { type: 'text', text: call.user }] : call.user,
          },
        ],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: call.schema } },
      },
      { signal },
    );
  } catch (error) {
    if (error instanceof Anthropic.APIUserAbortError) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });
    if (error instanceof Anthropic.APIError) throw new Error(aiErrorText(error.status));
    throw new Error(aiErrorText(undefined));
  }
  if (message.stop_reason === 'refusal') throw new Error('Die KI hat diese Anfrage abgelehnt. Thema umformulieren und noch einmal versuchen.');
  if (message.stop_reason === 'max_tokens') throw new Error('Die Antwort war zu lang. Bitte weniger Karten auf einmal erzeugen.');
  const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  if (!text) throw new Error('Die KI hat keine Karten geliefert. Bitte noch einmal versuchen.');
  return text;
}

export async function aiGenerate(provider: AiProvider, call: AiCall, signal?: AbortSignal): Promise<string> {
  if (provider === 'anthropic') return viaAnthropic(call, signal);
  if (provider === 'google') return viaFetch(provider, googleRequest(call), googleText, signal);
  return viaFetch(provider, openaiRequest(call), openaiText, signal);
}
