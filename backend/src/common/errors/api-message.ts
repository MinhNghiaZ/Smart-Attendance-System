import { BadRequestException } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import vietnamese from '../../i18n/vi/messages.json';

type MessageKey = keyof typeof vietnamese.api;
type MessageArgs = Record<string, string | number>;

export function apiMessage(key: MessageKey, args: MessageArgs = {}): string {
  const context = I18nContext.current();
  if (context) return context.t(`messages.api.${key}`, { args });

  // Background jobs and direct service calls have no HTTP locale.
  return vietnamese.api[key].replace(/\{(\w+)\}/g, (token, name: string) =>
    args[name] === undefined ? token : String(args[name]),
  );
}

export class LocalizedBadRequestException extends BadRequestException {
  constructor(key: MessageKey, args?: MessageArgs) {
    super(apiMessage(key, args));
  }
}
