# SectionLoop

SectionLoop is a Chrome extension that lets listeners loop a chosen part of a YouTube video and tune how it plays. This glossary defines the domain language; implementation details live elsewhere.

## Language

**Loop** (verb): To play a **Region** repeatedly — when playback reaches the Region's end, playback returns to the Region's start.

**Region**: The span of a video between the **Loop Start** (A) and **Loop End** (B) that can be looped. One video has at most one Region at a time.
_Avoid_: Segment, section (in prose), clip, ab, loop (as a noun for the span)

**Loop Start (A)**: The time in the video where the **Region** begins.

**Loop End (B)**: The time in the video where the **Region** ends. Must be after the Loop Start.

**Loop Toggle**: The single on/off control that enables or disables Looping of the **Region**. Turning it off returns the page to stock YouTube behavior for playback (hide toggles are unaffected).

**Loop Restore**: On revisiting a video with a saved **Region**, showing the **Region**'s markers with the **Loop Toggle** off — never auto-enabling looping.

**Hide Suggestions**: The toggle that hides YouTube's right-side suggestions rail on the watch page (or, when a playlist panel is present, only the recommendations inside it). Independent of other toggles; session-only, not persisted.

**Hide Comments**: The toggle that hides the comments section on the watch page. Independent of other toggles; session-only, not persisted.

**Playback Rate**: The global speed at which the video plays, chosen from preset values; remembered across sessions and shared by all videos.

**Watch Page**: A `www.youtube.com/watch?v=…` page — the only YouTube surface SectionLoop supports.

**Panel**: The SectionLoop control bar inserted between the channel row and the video details (description) area on the **Watch Page**.
