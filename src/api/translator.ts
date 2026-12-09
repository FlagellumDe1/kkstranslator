import axios from 'axios';

export type TLanguage = {
  language: string;
  name: string;
};

type TDictionaryPhonetic = {
  text?: string;
};

type TDictionaryEntry = {
  phonetic?: string;
  phonetics?: TDictionaryPhonetic[];
};

type TDeepLTranslateResponse = {
  translations: {
    text: string;
  }[];
};

const DEEPL_PROXY_URL = 'https://kkstranslator-proxy.flagellumde12001.workers.dev/';

const deepl = axios.create({
  baseURL: DEEPL_PROXY_URL,
});

const dictionaryApi = axios.create({
  baseURL: 'https://api.dictionaryapi.dev/api/v2/entries',
});

export async function getLanguages(): Promise<TLanguage[]> {
  const { data } = await deepl.get<TLanguage[]>('/v3/languages', {
    params: { resource: 'translate_text' },
  });
  return data;
}

export async function translate(
  text: string,
  sourceLang: string,
  targetLang: string,
): Promise<string> {
  const { data } = await deepl.post<TDeepLTranslateResponse>('/v2/translate', {
    text: [text],
    source_lang: sourceLang.toUpperCase(),
    target_lang: targetLang.toUpperCase(),
  });
  return data.translations[0]?.text ?? '';
}

export async function getPhonetics(word: string): Promise<string> {
  try {
    const { data } = await dictionaryApi.get<TDictionaryEntry[]>(`/en/${encodeURIComponent(word)}`);
    const entry = data[0];
    return entry?.phonetic ?? entry?.phonetics?.find((item) => item.text)?.text ?? '';
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.status === 404) {
      return '';
    }
    throw e;
  }
}
