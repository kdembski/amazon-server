import {
  APIButtonComponentWithURL,
  APIMediaGalleryComponent,
  APITextDisplayComponent,
  ButtonStyle,
  ComponentType,
} from "discord.js";

export const text = (content: string): APITextDisplayComponent => ({ type: ComponentType.TextDisplay, content });

export const linkButton = (label: string, emoji: { name: string; id: string }, url: string): APIButtonComponentWithURL => {
  return { type: ComponentType.Button, style: ButtonStyle.Link, label, emoji, url };
};

export const gallery = (url: string): APIMediaGalleryComponent => {
  return { type: ComponentType.MediaGallery, items: [{ media: { url } }] };
};
