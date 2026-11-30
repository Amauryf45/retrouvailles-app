import { Fragment } from "react";

// Texte d'une nouvelle : paragraphes séparés par une ligne vide, liens cliquables.
export function NewsText({ body }: { body: string }) {
  return (
    <div className="space-y-3 leading-relaxed text-[#d4d7f5]">
      {body.split(/\n\s*\n/).map((para, i) => (
        <p key={i} className="whitespace-pre-line">
          {para.split(/(https?:\/\/[^\s]+)/g).map((part, j) =>
            /^https?:\/\//.test(part) ? (
              <a key={j} href={part} target="_blank" rel="noreferrer" className="link break-all">
                {part}
              </a>
            ) : (
              <Fragment key={j}>{part}</Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
