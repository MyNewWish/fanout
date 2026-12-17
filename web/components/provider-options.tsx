// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * A Provider's post options, generated from its options JSON Schema: text and number inputs, choices
 * and checkboxes. Providers with no options show nothing.
 */
import type { ProviderSummary } from "../../shared/api";
import type { JsonObject, JsonValue } from "../../shared/domain";
import { INPUT_CLASS } from "./field-input";
import { Card } from "./ui";

/** One property of an options schema, as zod writes it. */
interface OptionSchema {
  type?: string;
  enum?: string[];
  title?: string;
  description?: string;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
}

/** The options a schema describes, in order. */
export function listOptions(schema: JsonObject): [string, OptionSchema][] {
  const properties = (schema.properties ?? {}) as Record<string, OptionSchema>;
  return Object.entries(properties);
}

/** The options card for one Provider; null when it has none. */
export function ProviderOptionsCard({
  provider,
  accountLabels,
  values,
  errorField,
  errorMessage,
  onChange,
}: {
  provider: ProviderSummary;
  accountLabels: string[];
  values: JsonObject;
  errorField: string | null;
  errorMessage: string | null;
  onChange: (values: JsonObject) => void;
}) {
  const options = listOptions(provider.optionsSchema);
  if (options.length === 0) return null;
  const set = (key: string, value: JsonValue | undefined) => {
    const next = { ...values };
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    onChange(next);
  };
  return (
    <Card>
      <h2 className="font-display m-0 text-lg font-bold">
        {provider.name}
        {accountLabels.length ? ` · ${accountLabels.join(", ")}` : ""}
      </h2>
      <div className="mt-3 flex flex-col gap-4">
        {options.map(([key, option]) => {
          const label = option.title ?? key;
          const error = errorField === `optionsByProvider.${provider.id}.${key}` ? errorMessage : null;
          const helpId = `${provider.id}-${key}-help`;
          const help = error ?? option.description;
          const helpLine = help ? (
            <span id={helpId} className={`${error ? "text-bad" : "text-muted"} text-[13px] font-normal`}>
              {help}
            </span>
          ) : null;
          if (option.type === "boolean") {
            return (
              <label key={key} className="flex flex-col gap-1 text-[15px]">
                <span className="flex items-center gap-2.5">
                  <input type="checkbox" className="size-5" checked={values[key] === true} aria-describedby={help ? helpId : undefined} onChange={(event) => set(key, event.target.checked)} />
                  {label}
                </span>
                {helpLine}
              </label>
            );
          }
          if (option.enum) {
            return (
              <fieldset key={key} className="m-0 flex flex-col gap-1.5 border-0 p-0" aria-describedby={help ? helpId : undefined}>
                <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {option.enum.map((choice) => (
                    <label key={choice} className="flex items-center gap-2 text-[15px]">
                      <input type="radio" name={`${provider.id}-${key}`} checked={values[key] === choice} onChange={() => set(key, choice)} />
                      {choice}
                    </label>
                  ))}
                </div>
                {helpLine}
              </fieldset>
            );
          }
          const isNumber = option.type === "number" || option.type === "integer";
          return (
            <label key={key} className="flex flex-col gap-1.5 text-sm font-semibold">
              {label}
              <input
                className={INPUT_CLASS}
                type={isNumber ? "number" : "text"}
                min={option.minimum}
                max={option.maximum}
                maxLength={option.maxLength}
                step={option.type === "integer" ? 1 : "any"}
                value={values[key] === undefined ? "" : String(values[key])}
                aria-invalid={error ? true : undefined}
                aria-describedby={help ? helpId : undefined}
                onChange={(event) => set(key, isNumber ? (event.target.value === "" ? undefined : Number(event.target.value)) : event.target.value)}
              />
              {helpLine}
            </label>
          );
        })}
      </div>
    </Card>
  );
}
