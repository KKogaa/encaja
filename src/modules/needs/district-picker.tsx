"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { FieldError, Hint, Input, invalid } from "@/components/field";
import { Icon } from "@/components/icon";
import { ErrorNotice } from "@/components/notice";
import { matchesDistrict } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { DistrictsState } from "@/modules/districts/use-districts";

function Chips({
  chosen,
  onRemove,
}: {
  chosen: District[];
  onRemove: (slug: string, index: number) => void;
}) {
  return chosen.map(({ slug, name }, index) => (
    <button
      key={slug}
      type="button"
      aria-label={`Quitar ${name}`}
      onClick={() => onRemove(slug, index)}
      className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control bg-tint-strong pr-2 pl-3.5 font-semibold active:bg-quiet-pressed"
      data-chip
    >
      {name}
      <Icon name="close" />
    </button>
  ));
}

function Combobox({
  options,
  inputRef,
  error,
  onChoose,
}: {
  options: District[];
  inputRef: React.Ref<HTMLInputElement>;
  error?: string;
  onChoose: (slug: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = options.filter((district) =>
    matchesDistrict(district, query),
  );
  const expanded = open && matches.length > 0;
  const noMatch = open && query.trim() !== "" && matches.length === 0;
  const optionId = (index: number) => `${id}-${index}`;

  function close() {
    setOpen(false);
    setActive(0);
  }

  function choose(district: District) {
    onChoose(district.slug);
    setQuery("");
    close();
  }

  function move(step: number) {
    const next = expanded
      ? (active + step + matches.length) % matches.length
      : 0;
    setOpen(true);
    setActive(next);
    document
      .getElementById(optionId(next))
      ?.scrollIntoView?.({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      return move(event.key === "ArrowDown" ? 1 : -1);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setQuery("");
      return close();
    }
    if (event.key !== "Enter" || !open) return;
    event.preventDefault();
    if (matches[active]) choose(matches[active]);
  }

  return (
    <div>
      <div className="relative">
        <Input
          ref={inputRef}
          role="combobox"
          aria-label="Agregar distrito"
          aria-expanded={expanded}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={expanded ? optionId(active) : undefined}
          autoComplete="off"
          placeholder="Agregar distrito (ej. San Borja)"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(event.target.value.trim() !== "");
          }}
          onKeyDown={onKeyDown}
          onBlur={close}
          className="w-full"
          {...invalid("districts-error", error)}
        />
        <ul
          id={id}
          role="listbox"
          aria-label="Distritos"
          hidden={!expanded}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-72.75 overflow-y-auto rounded-control border-[1.5px] border-muted bg-card"
        >
          {expanded &&
            matches.map((district, index) => (
              <li
                key={district.slug}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(district)}
                className="flex min-h-12 cursor-pointer items-center px-3.5 hover:bg-tint aria-selected:bg-tint-strong"
              >
                {district.name}
              </li>
            ))}
        </ul>
      </div>
      <Hint role="status" className={noMatch ? "mt-2.5" : "sr-only"}>
        {noMatch && `Ningún distrito coincide con «${query.trim()}».`}
      </Hint>
    </div>
  );
}

function Picker({
  districts,
  selected,
  error,
}: {
  districts: District[];
  selected: string[];
  error?: string;
}) {
  const [slugs, setSlugs] = useState(() => new Set(selected));
  const chips = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chosen = districts.filter(({ slug }) => slugs.has(slug));

  function remove(slug: string, index: number) {
    const next =
      chips.current?.querySelectorAll<HTMLElement>("[data-chip]")[index + 1];
    (next ?? input.current)?.focus();
    setSlugs((previous) => new Set([...previous].filter((s) => s !== slug)));
  }

  return (
    <div className="space-y-2.5">
      {chosen.length > 0 && (
        <div ref={chips} className="flex flex-wrap gap-2.5">
          <Chips chosen={chosen} onRemove={remove} />
        </div>
      )}
      {chosen.map(({ slug }) => (
        <input key={slug} type="hidden" name="districts" value={slug} />
      ))}
      <Combobox
        options={districts.filter(({ slug }) => !slugs.has(slug))}
        inputRef={input}
        error={error}
        onChoose={(slug) => setSlugs((previous) => new Set(previous).add(slug))}
      />
    </div>
  );
}

export function DistrictPicker({
  state,
  selected,
  error,
}: {
  state: DistrictsState;
  selected: string[];
  error?: string;
}) {
  return (
    <>
      {state.status === "loading" && <p role="status">Cargando distritos…</p>}
      {state.status === "error" && (
        <ErrorNotice>No cargaron los distritos. Recarga la página.</ErrorNotice>
      )}
      {state.status === "ready" && (
        <Picker districts={state.districts} selected={selected} error={error} />
      )}
      <FieldError id="districts-error" error={error} />
    </>
  );
}
