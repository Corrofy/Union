import { ink } from "@union"

export function NotePreview() {
  return (
    <article className="p-5">
      <h1 className="text-[28px] leading-[34px] font-bold">A note for the walk home</h1>
      <div className="mt-5 space-y-3 text-[17px] leading-[26px]">
        <p>Write down the day as you remember it, then link the people and places that were part of it.</p>
        <p>Ties into <span style={{ color: ink("var(--notes)") }} className="font-medium">Union</span> and the daily plan.</p>
      </div>
    </article>
  )
}
