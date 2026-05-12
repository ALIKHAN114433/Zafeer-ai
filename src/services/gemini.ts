import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

export const ai = new GoogleGenAI({ apiKey: apiKey! });

export interface Message {
  role: 'user' | 'model';
  content: string;
  attachments?: string[]; // base64 images
}

export type AIModel = 'gemini-3-flash-preview' | 'gemini-2.0-flash-exp' | 'gemini-2.5-pro';

export interface ChatOptions {
  model?: AIModel;
  systemInstruction?: string;
}

export async function* sendMessageStream(messages: Message[], options: ChatOptions = {}) {
  const modelName = options.model || "gemini-3-flash-preview";
  const systemInstruction = options.systemInstruction || "You are Zafeer AI, a professional and highly capable artificial intelligence. Provide elegant, precise, and sophisticated responses.";
  
  const history = messages.slice(0, -1).map(m => ({
    role: m.role,
    parts: [{ text: m.content }]
  }));

  const lastMessage = messages[messages.length - 1];
  const parts: any[] = [{ text: lastMessage.content }];
  
  if (lastMessage.attachments) {
    lastMessage.attachments.forEach(data => {
      const [mime, base64] = data.split(';base64,');
      parts.push({
        inlineData: {
          mimeType: mime.split(':')[1],
          data: base64
        }
      });
    });
  }

  const chat = ai.chats.create({
    model: modelName,
    history,
    config: {
      systemInstruction
    }
  });

  const result = await chat.sendMessageStream({
    message: parts
  });

  for await (const chunk of result) {
    if (chunk.text) {
      yield chunk.text;
    }
  }
}

export async function generateImage(prompt: string) {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [{ text: prompt }]
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return null;
}
