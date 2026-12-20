# Verify a built page by hand

`finalize` does this for you and is the default. Use this list when no Chrome is found, or to look deeper after a receipt.

Playwright blocks `file://`: serve the output folder first (`python3 -m http.server <port>` inside it, `py -m http.server` on Windows without `python3`) and open `http://localhost:<port>/index.html`. Check `index.html` at desktop width, narrow width (`400px`), and dark theme.

- Pure scrolling reveals every screen and step with zero required clicks.
- Keyboard: `↓`/`↑` (screens), `→`/`Space` (steps), `Enter`/`d` (centered `more` popup), `b` (robot), `m` (map open/close and arrow keys), `1`-`9` (jump), `r` (replay), `t` (theme), `?` (shortcuts), `Esc`.
- Stage and quiz (when used): `f` opens the full screen, `Shift` + `→`/`←` hop between staged graphics without closing it, `q` opens the quiz, `1`-`5` answer a choice, `Esc` closes the quiz and then the stage; reopen a quiz several times and see the right option land in different places.
- Map: jumping to screen 1 (`h1`), the last screen, and back after pressing interactive buttons leaves zero console errors.
- Scroll format: also check both languages, both themes and `390px` width (no sideways scroll).

Two fixing passes at most, then report what remains.
