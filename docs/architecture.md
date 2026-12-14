# Game Architecture

## Scope

Architecture specification for the command-driven RTS game and initial room (Vite, TypeScript, Phaser 4.2.1).

## Architectural Decisions

- **Phaser Scene**: `GameScene` owns the Phaser runtime scene, hosting in-view command input and feedback.
- **Viewport Scaling**: 1920×1080 scene with Phaser `FIT` scaling, centered with dark letterboxing; no browser fullscreen.
- **Authoritative Model**: Domain state is authoritative in TypeScript; Phaser objects strictly render domain state.
- **Virtual Hierarchy**: Virtual paths (`Room`, `WorldObject`) are domain metaphors; no OS filesystem or host shell access.
- **Command Whitelist**: Only registered virtual command executors run, one per line (no pipes, chaining, or scripting).
- **Execution & Simulation**: Commands run synchronously; autonomous behavior advances in fixed simulation ticks (input mode sets Time Scale, ADR 0005).
- **Process Model**: `ProcessDefinition` is reusable behavior; `ProcessInstance` tracks runtime state per world object.
- **Tick Engine**: `TickSimulationEngine` accumulates time into fixed 60 Hz (`1000/60` ms) ticks. A tick runs the processes (which apply Forces), `MvDrive`, the physics step, the processes' `afterPhysics` hooks, contacts, and `MvDrive.settle`, in stable object order.
- **Collision & Reach**: Domain collision logic (`CollisionWorld`, axis-aligned boxes plus circles) handles overlap, reach, and targeting without Phaser physics (ADR 0007, ADR 0011). Interaction ignores Discovery (ADR 0006).
- **Contacts**: Collider Tags on objects and a generic `ContactResolver` decide what a touch triggers (ADR 0008); whether two objects Collide is decided by the same tags (`collidesPhysically`).
- **Physics & Throws**: all movement is Forces integrated by `PhysicsWorld` (drag, speed cap, Collisions with restitution); `acc` applies a Throw through `MvDrive` (ADR 0010, superseding the flight rules of ADR 0009).
- **Persistence**: `SaveRepository` (`LocalStorageSaveRepository`) stores snapshots with domain state and command history.
- **Editor Theme & DRY Guardrails**: Editor scenes and overlays share visual theme constants (`editorTheme.ts`) and storage fallbacks (`editorStorage.ts`). Automated duplication verification is gated via `npm run check:dry` (JSCPD + TypeScript).
- **Main-room Guard IDs**: The room's three guards use `guard_a`, `guard_b`, and `guard_c`; `guard` remains the legacy role/prefab identifier and is not a main-room instance ID.

## Runtime Responsibilities

### Phaser Scene

`TitleScene` (1920×1080 reference space) presents the initial terminal-style monochrome main menu (`'title'`) with start (new game), resume, and help options (`[SETTING]` is hidden from the menu, but its underlying subscreen implementation and settings persistence are retained for direct programmatic access and future use). With no valid Save Slot, it shows `[START]` and `[HELP]`; with a valid Save Slot, `[START]` becomes `[NEW GAME]`, `[RESUME]` is inserted after it, and `[NEW GAME]` stays initially selected. `[START]` launches a fresh GameScene immediately because no prior progress exists. `[NEW GAME]` opens an in-menu `"START A NEW GAME FROM THE BEGINNING?"` confirmation with `[ YES ] [ NO ]`; `[ NO ]` is selected by default, and YES launches a fresh GameScene. `[RESUME]` requests save hydration. Confirmation question text uses `TEXT_COLOR` (`#d6d6d6`), while active selection arrows use `COLOR_WHITE` and inactive choices use `COLOR_DIM`. Title Help and Pause Help use the same content and hide the `MOVEMENT & COMBAT` section until a valid save exists. Other Help sections continue to derive tutorial unlocks from the saved or active Room: entering Tutorial2 enables Command Line, Virtual Commands, and Typeing Tips; recorded-command shortcuts are **hidden in-game by default** (`getTutorialFeatureUnlocks` keeps `recordedCommands: false` unless `{ allowRecordedCommands: true }` is passed). Transitioning between the main menu and subscreen views (`[HELP]` and preserved `[SETTING]`) plays a shell animation typing commands (`help`, `./setting`, or `./menu` in `TitleScene`, and `help`, `./setting`, or `./pause` in `PauseScene`) into `guest_terminal:~$`, pausing for execution, and performing a rapid linear scroll transition into the target view. The Settings screen features a Command Typing Mode selector (`'hold-shift'`, `'hybrid'` or `'enter-sticky'`, persisted to `localStorage` key `hack-game.command-typing-mode`) and a Sound (PC Speaker) toggle (`[ OFF ] - [ ON ]`, defaulting to enabled `true` and persisted to `localStorage` key `hack-game.sound-enabled`, synced with `gameSoundEngine.setMuted(...)`), before navigating to `[ RETURN ]` to return to the main menu. Focus order and key navigation live in `settingsFocus.ts`, and the Help view dynamically reflects the active mode's control bindings and lists in-game shortcuts (including Space / P). Locked sections are omitted. `createGame` boots with `TitleScene`.

`GameScene` (1920×1080 reference space) mounts Room 1 domain state, session, room/object views, input, feedback, and outcome panels, forwarding Phaser's frame delta to `GameSession`. It hides the OS mouse cursor (`setDefaultCursor('none')`) during active gameplay and restores it (`''`) when UI is active (Pause Menu, Game Over / Congratulations outcome panels, F1 Command Editor) or on scene shutdown (so Main Menu and editors keep the cursor visible).

**World view offset and command output (`GameScene`).** The world camera is scrolled by `-WORLD_VIEW_OFFSET_Y` (50 px, `presentation/worldViewLayout.ts`), so the room, walls and sprites sit 50 px lower; the HUD and panels on the UI camera do not move, and domain/editor Room coordinates are unchanged. Everything Room-anchored that is drawn on the UI camera adds the same offset: name and door labels (`PhaserRoomView.setOverlayOffsetY`), the inline command prompt and the macro indicator (fed `py + WORLD_VIEW_OFFSET_Y`). The Mouse Target converts the cursor back with `screenToRoomY`. `GameScene.submitAndShow` is the single path for typed and slot-replayed commands: it calls `session.submitCommand`, records the result in the `CommandLog` (`commands/CommandLog.ts`; in memory only, separate from `commandHistory`, cleared in `create()` so it survives Room travel and Room Reset but not a scene restart), re-renders `PhaserCommandLogView`, and for a `rejected` result spawns a floating error. `PhaserCommandLogView` draws the log bottom-right (right edge x=1824, bottom y=1040) in a fixed `COMMAND_LOG_HEIGHT` (`COMMAND_LOG_ROWS` = 12 rows × 20 px = 240 px); `layoutCommandLog` (`presentation/commandLogLayout.ts`) hard-wraps rows to `COMMAND_LOG_COLUMNS` and keeps only the newest rows that fit, so older rows fall off the top (no scrolling). Each entry shows `$ <command>` in `COLOR_PROMPT`; only a rejected command adds its message below, indented, in `COLOR_ERROR` (`#e3595b`); a success shows no result. `PhaserErrorFloatView` spawns the same message in `COLOR_ERROR` above the Player Character (above the name label) and, driven by the unscaled frame delta (`update(delta)`) so Command Mode does not slow it, raises it `ERROR_FLOAT_RISE_PX` while fading it out over `ERROR_FLOAT_DURATION_MS` (`computeErrorFloat`); each error is independent and does not follow the player. Both views' containers are registered as UI elements so the glitch shader does not distort them, and they re-run `configureCameraFilters` when their children change. The F1 Command Editor's `submitCommand` is not logged. The HUD hint and tutorial prompt banners overlay the top of the room, so `BANNER_TOP` includes `WORLD_VIEW_OFFSET_Y`; their clipping mask is built against the camera that draws the HUD (`PhaserGameHud`'s `viewCamera`, the UI camera from `GameScene`), not `cameras.main`, whose scroll would otherwise draw the mask 50 px off and hide the text.

`PauseScene` (`'pause'`) is a Phaser overlay launched over `GameScene` by Space or P (`GameScene.handleKeyDown` routes Space and P to `openPause()` in movement mode unless the game-over menu is active; a Command Mode draft is kept and a Shift-opened prompt becomes Enter-closed). Opening it pauses the GameScene update loop and sets the `SimulationClock` Time Scale to `0`; resuming restores the Input Mode's natural scale through `GameSession.syncTimeScale()`. PauseScene shares terminal subscreen rendering and animations with TitleScene through `pauseSceneHelpers.ts`; paired scrolling transitions are implemented in reusable `presentation/uiTransitions.ts`. Opening expands scene content from the live player position via `expandFromPoint()`, then restores the pause UI's scene-coordinate frame for later subscreen navigation; confirming `[START]` or `[RESUME]` types `./main`, then `shrinkToPoint()` uniformly collapses scene content toward the room spawn or live player position. `[RESUME]` closes the overlay and resumes the game; pressing Space or P from the pause menu also confirms resume (typing `./main` and shrinking back to the game). Space and P are ignored during subscreen navigation or confirmation. The menu provides `[RESUME]`, `[ROOM RESET]`, `[HELP]`, and `[TITLE]` (`[SETTING]` is hidden from the menu, while its subscreen rendering and settings persistence logic remain intact in the codebase; `[ROOM RESET]` types `./main`, shrinks and resumes like `[RESUME]`, then calls `GameScene.resetRoomFromMenu()`, which applies the same guard and `resetRoom()` as the R key); the main menu also hides the `RECORDED COMMANDS` side panel by default (`buildRecordedCommandsBox` is only shown when `GameScene.isRecordedCommandsAllowed()` is `true`). Assigned recorded-command labels (when shown) use `COLOR_PROMPT` (`#9f9f9f`) and empty slots use `COLOR_DIM`; navigation hints across the title, pause menu, and setting subscreens use `COLOR_DIM` (`#505050`). Pure white remains reserved for active selections and hero titles. The pause overlay and outer border are scene-level graphics, ordered behind the UI and above it respectively, so the game world is dimmed without graying out the pause content and the frame remains persistent through setting/help subscreen scroll transitions. `create()` resets selection back to `[RESUME]` and clears any confirmation or subscreen state so subsequent pause sessions start clean. `[TITLE]` shows an in-menu `[ YES ] [ NO ]` confirmation (default NO); YES types `./menu`, then `scrollOut()` slides the pause menu off the top before stopping `GameScene` and starting `TitleScene`, abandoning the live run while leaving the Save Slot untouched. It is not registered in the editor hotkey routing. Help content separates command-line navigation tips into `-- TYPEING TIPS --` from general `-- SHORTCUTS --`.

`InlineCommandInputView` renders a single-line command prompt (`$ <command>`) floating directly beneath the Player Character while holding Shift (styled with `TERMINAL_FONT`, `0x000000` panel background, `0x333333` border, `COLOR_PROMPT` prompt, and `TEXT_COLOR` typed text), and automatically types `acc` character-by-character at `TYPING_SPEED_MS` whenever opened. `PhaserGameHud` owns the main-game room header (`COLOR_PROMPT`), a top-right `press <space> to open menu` hint (`COLOR_DIM`; F1–F4 editor shortcuts still work but are no longer listed), and the room's hint banner along the top of the room (centered at `x = 960`, dynamically sized to its text width clamped between `MIN_BANNER_WIDTH` and `BANNER_WIDTH` so north-wall torches and embers remain visible, styled with `TERMINAL_FONT`, `PANEL_BG` [0x000000, 0.90 alpha], `0x333333` border, and animated with a typewriter text reveal at `TYPING_SPEED_MS` [15 ms/char] on room transition, hidden in rooms without a `hint`). In tutorial1, the banner instead shows `<W A S D> Move`, then uses the shared scroll transition to replace it with `<J> Attack` when the dagger is equipped; only the prompt text scrolls within the clipped banner bounds while the popup panel remains stationary. Move types when first shown; Attack types after the scroll completes, or immediately when no tween is available. Both use `TYPING_SPEED_MS`. After the dummy is defeated, the attack prompt fades out over `POPUP_FADE_DURATION_MS`. `StagedTutorialPrompts` in `presentation/StagedTutorialPrompts.ts` reuses the same clipped banners and scroll/fade transitions for Tutorials 2 and 3. Tutorial2 teaches how the selected Command Typing Mode opens Command Mode, shows the command from its `type: ...` room hint (currently `type: acc dagger guard`), then shows the mode-appropriate execution key after that command is drafted; the prompt fades after submission. Enter + Sticky mode uses “Press ENTER to execute.” Tutorial3 starts with `<Hold 8,9,0> record command`, advances to `<8,9,0> replay command` after recording a slot during that room visit, and fades after a slot is tapped (hidden in-game when `allowRecordedCommands: false`, and `tutorial3` itself is currently in `UNUSED_ROOM_IDS` in `roomSequence.ts`). Existing recorded slots do not skip the recording prompt. These guidance prompts leave both rooms' combat objectives and Exit requirements unchanged. Title/Pause menu scrolling remains unchanged. Scroll and fade transitions are reusable presentation utilities in `uiTransitions.ts`. All in-game control hints, live health, and status previously in the lower-left HUD panel have been removed in favor of the main menu's `[HELP]` reference and clean viewport presentation. The main game uses a dark blue background and retains the shared Room coordinates so editor layouts and domain collision remain consistent. HUD objects are destroyed on scene shutdown. No Mana or identity statistics are shown until those systems exist. In Command Mode, the inline prompt accepts printable ASCII, cursor editing, tab completion, and history navigation (`Up`/`Down`); releasing Shift executes the command (Enter also submits). In Movement Mode, it is hidden. `PhaserRoomView` projects world objects to Phaser sprites (while the Input Mode is Command Mode, the living Player Character is drawn with a command pose in place of idle and walking frames: a 32×32 pose with a hand on the hip, a raised finger, and the head lowered so the hood shadows the eyes. `commandPoseTextureKey` (`presentation/CommandPose.ts`) picks one of three frames from the draft's `AccPreview`. `GameScene.resolveDraftPreview` resolves that preview once per frame and passes it to both `PhaserRoomView.update` and the Throw Glitch, so the pose changes on the same frame the glitch marks objects. For a draft like `acc A B`: until `A` names a source it uses `PLAYER_COMMAND_POSE_START_TEXTURE_KEY` (`command-pose-start.png`, eyes fully in shadow); once `A` resolves to sources it uses `PLAYER_COMMAND_POSE_TEXTURE_KEY` (`command-pose.png`, a green spark glinting where an eye would be); and once `B` resolves to a target it uses `PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY` (`command-pose-charged.png`, which also has a green diamond spark above the raised fingertip). Drafts for other commands keep the start frame. The hacker goes back to idle and walking frames when the prompt closes. After a successful command (typed or replayed from a slot), `GameScene.submitAndShow` calls `PhaserRoomView.playExecutePose()`, which shows `PLAYER_EXECUTE_POSE_TEXTURE_KEY` (`characters/player/execute-pose.png`: a low forward lunge (head pushed forward with the hood tail whipping back, front knee bent, back leg stretched out), with the hand on the hip and the other swept down into an open claw with a green swipe trail, in a deep lunge with the back leg stretched far behind and the front knee bent) for `EXECUTE_POSE_DURATION_MS`, timed by `ExecutePose` (`presentation/ExecutePose.ts`) on the unscaled frame delta. Any player input cancels it through `cancelExecutePose()`: a key press in Movement Mode, a held movement key (`GameSession.isMoveInputHeld()`, checked each frame), or opening the command prompt. So it plays only while the player is idle, including while the hacker is flying in a Throw. While a weapon the living Player Character holds is mid-swing (`isSwingingEquippedWeapon` in `presentation/AttackPose.ts`: an equipped `role: 'weapon'` object with `attackElapsedMs < attackDurationMs`, started by `GameSession.attack` on hit or miss), the hacker shows `PLAYER_ATTACK_POSE_TEXTURE_KEY` (`characters/player/attack-pose.png`: a thrusting lunge with the far arm driven straight out from behind the torso to the gripping fist, the near hand on the hip, eyes in hood shadow, front knee bent and back leg stretched behind). Unarmed attacks never show it. The command pose wins over the attack pose, the attack pose wins over the execute pose, and the defeated Player Character keeps its death textures; orienting characters horizontally based on `facing` via `flipX`, and rendering equipped items in local holder coordinates `WEAPON_HOLD_OFFSET = { x: 20, y: 26 }` mirrored with the holder's facing direction, translating equipped weapon position along the horizontal facing axis during attacks by configured `weaponAttackDistance` (defaulting to `DEFAULT_DAGGER_ATTACK_DISTANCE`) over the weapon's attack duration without rotating the held weapon or lunging the holder body, while thrown weapons in flight rotate via `computeThrownWeaponAngle` [spears align to velocity/target, daggers spin] with pixel motion trails via `drawThrownWeaponTrails`) and overhead labels (displaying object names by default and `hacker` for the player character; overhead health bars are removed and labels with health transition from soft white `#d6d6d6` to crimson red `#e3595b` based on `health / maxHealth`, while equipped items append `,dagger` in `TEXT_COLOR` so only the holder's label color changes); `PhaserGameOutcomePanel` displays Game Over / Congratulations states (choosing `RESET` shrinks the Game Over panel over `GAME_OVER_SHRINK_MS` via `shrinkContainerToPoint` in `presentation/uiTransitions.ts` before restarting `GameScene` with `playResetGlitch: true`).

### Input Modes

| Mode | Time Scale | Player Control | Combat & Actions |
|---|:---:|---|---|
| **Movement** | 1.00 | WASD (responsive physics, turning left/right) | J: attack (auto-pickup on contact), Space / P: pause |
| **Command** | 0.25 | Disabled (or latched direction) | Ignored |

- **Shell Entry & Exit**:
  - In **Hold Shift mode** (`'hold-shift'`): Holding Shift while in Movement Mode opens the inline command prompt (`$ `) under the player. Releasing Shift executes the command (if non-empty) and closes the prompt, returning to Movement Mode. Releasing Shift without typing anything cancels and clears the prompt. Enter also submits.
  - In **Enter + Sticky mode** (`'enter-sticky'`): Shift is disabled. Pressing Enter or Tab in Movement Mode opens the inline command prompt. Pressing Enter executes typed commands and closes the prompt; pressing Enter on an empty prompt closes the bar without executing.
- In **Hybrid mode** (`'hybrid'`, default): both entries work. Shift opens the prompt and its release submits/cancels; Enter or Tab opens it and Enter submits (empty Enter closes; Tab inside the prompt only completes). The key that opened the prompt decides how it closes (`GameScene.enteredByShift`); `shiftOpensCommandInput` / `enterOpensCommandInput` in `gameSettings.ts` define which keys open it per mode.
  - Space and P do not close the command prompt in any mode; they type literal characters into the prompt.
- **Submission**: Commands are submitted and executed when Shift is released (in hold-shift mode) or when Enter is pressed, returning to Movement Mode.
- **Recorded Commands (Macros)**: **hidden in-game by default** (`GameScene` defaults `allowRecordedCommands` to `false`, `getTutorialFeatureUnlocks` returns `recordedCommands: false` unless `{ allowRecordedCommands: true }` is passed, `PauseScene` omits the `RECORDED COMMANDS` panel, Help omits the `8, 9, 0` / `HOLD 8, 9, 0` shortcuts, and `PhaserGameHud` suppresses `tutorial3` record prompts when `allowRecordedCommands: false`). The underlying implementation (`commandSlots.ts`, `GameSession` slot methods, `MacroIndicatorView`, `recordedCommandsBox.ts`, `StagedTutorialPrompts` tutorial3 support, and `GameScene.init({ allowRecordedCommands: true })`) is preserved in code:
  - Slots `8`, `9`, and `0` store pre-recorded commands.
  - When enabled (`allowRecordedCommands: true`), in Movement Mode, pressing `8`, `9`, or `0` (releasing before 0.5s) directly executes the recorded command with the live cursor context `{ mouse: mousePoint }` without opening the inline prompt or changing time scale, displaying `[<slot>: <command>]` in a transient indicator pill beneath the player (styled with `TERMINAL_FONT`, `0x000000` background, `0x333333` border, and `TEXT_COLOR`, visible for `POPUP_DISPLAY_DURATION_MS` [1200 ms] and fading out over `POPUP_FADE_DURATION_MS` [100 ms] exported from `uiTheme.ts`). If the slot is empty, an empty warning is shown.
  - When enabled, in Movement Mode, holding `8`, `9`, or `0` displays a progress bar beneath the player (`[RECORDING SLOT <slot>]`) once hold time exceeds `RECORD_HOLD_SHOW_DELAY_MS` (`RECORD_HOLD_DURATION_MS / 4`), starting the progress bar from 0 and filling across the remaining hold duration (`RECORD_HOLD_DURATION_MS - RECORD_HOLD_SHOW_DELAY_MS`). When full, it records the most recently executed command in `commandHistory` to that slot, displaying `[SLOT <slot> RECORDED: <command>]` beneath the player. Releasing before completion cancels recording and executes the slot's current command (or shows an empty slot warning).
  - Slots are owned by `GameSession` (loaded from and persisted to `localStorage` key `hack-game.command-slots`), not by `WorldState` or the Save Slot snapshot, so Room Reset, Save Points and loading never change them; only holding `8`, `9` or `0` records into them.
  - When enabled, the Pause Scene main menu displays a `RECORDED COMMANDS` panel showing current slot assignments without a footer legend.
- **Latched Movement**: Holding Shift while holding movement keys latches velocity until collision, room exit, or release/submission; latched keys are suppressed from typing input.
- **Prompt**: Displays `$ ` (current room is displayed in the HUD header).
- **Time Dilation Visual Feedback (Cyber Glitch Shader & Camera Isolation)**: Entering Command Mode activates the WebGL camera filter (`TimeDilationGlitchView`, registered as `FilterGlitch` via `GlitchFilterRenderNode`), applying horizontal block displacement and RGB chromatic aberration over the scene while time is dilated to 0.25x. To ensure the UI remains 100% crisp and legible while typing, `GameScene` uses a dual-camera architecture:
  - **World Camera (`mainCamera`)**: Renders the game background, room walls, and world object sprites with the glitch filter applied. It ignores all UI containers and tactical overlays.
  - **UI Camera (`uiCamera`)**: Dedicated overlay camera with transparent background that renders registered UI containers (`PhaserGameHud`, `InlineCommandInputView`, `MacroIndicatorView`, `PhaserGameOutcomePanel`, `CommandEditorOverlay`) and tactical room overlays (`labelById` entity name labels, `doorLabels`, and `roomTitle`) with zero filters applied during normal gameplay and Command Mode.
  - **Whole-Screen Reset Glitch**: `TimeDilationGlitchView` also mounts a secondary `GlitchFilterController` (`uiFilter`) onto `uiCamera` that stays inactive during Command Mode and activates alongside `mainCamera` only when `triggerResetGlitch()` runs on reset (pressing `R`, Pause Menu `ROOM RESET` after its `./main` + `shrinkToPoint` transition, or Game Over `RESET` after `PhaserGameOutcomePanel` shrinks over `GAME_OVER_SHRINK_MS` and restarts `GameScene` with `playResetGlitch: true`). The burst applies heavy whole-screen slice displacement (`RESET_GLITCH_SHAKE_POWER_MIN/MAX`, `RESET_GLITCH_BLOCK_SIZE_MIN/MAX`, `RESET_GLITCH_COLOR_RATE`, `RESET_GLITCH_SHAKE_SPEED`) and decays over `RESET_GLITCH_DURATION_MS` (all exported from `presentation/glitchShaderConstants.ts`).
  - All shader tuning parameters (`DEFAULT_GLITCH_SHAKE_POWER` range `[0.0005, 0.005]`, `DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT` [0.006], `DEFAULT_GLITCH_SHAKE_BLOCK_SIZE` range `[16.0, 64.0]`, `DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC` [0.35s], `DEFAULT_GLITCH_TIME_SECTIONS` profiles, `DEFAULT_GLITCH_TIME_SECTION_MODE` ['random'], `DEFAULT_GLITCH_SHAKE_RATE` [1.0], `DEFAULT_GLITCH_SHAKE_SPEED` [0.001], `DEFAULT_GLITCH_SHAKE_COLOR_RATE` [0.003], impulse multipliers `DEFAULT_GLITCH_IMPULSE_MULTIPLIER` / `DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER` / `DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER`, and impulse/fade durations) are isolated and exported from `presentation/glitchShaderConstants.ts` for human adjustment. In the shader, both horizontal displacement power and block slice thickness are computed pseudo-randomly per-row within the active time section's ranges, dynamically evolving across discrete time sections. Entering and exiting Command Mode triggers an impulse burst that multiplies `shakeColorRate` and `shakePowerMax` by the impulse multipliers and decays smoothly over `DEFAULT_GLITCH_IMPULSE_START_DURATION_MS` / `DEFAULT_GLITCH_IMPULSE_END_DURATION_MS`, providing crisp transition feedback while keeping the command prompt, HUD, macro feedback, and battlefield completely legible.
- **Throw Glitch (per-sprite filter)**: The sprite that `acc` names glitches, separately from the camera glitch: it switches at random between normal and a high-pass image, gets blocky noise, and is cut into slices shifted along a displacement line. Naming the source in the command draft starts it with horizontal shifts; once the target resolves (World Object, Exit, or Mouse Target when enabled) the line runs from source to target and follows both every frame. After submitting, it continues while the source is in a Throw, aimed at the live target object or the fixed target point, then fades over `THROW_GLITCH_FADE_OUT_MS`. Like Command Mode, it plays impulses that multiply slice shift and noise and decay with a cubic ease-out: a bigger one when the source is first named (`THROW_GLITCH_SOURCE_IMPULSE_MULTIPLIER` / `_DURATION_MS`) and a smaller one when the target first resolves (`THROW_GLITCH_TARGET_IMPULSE_MULTIPLIER` / `_DURATION_MS`). The source impulse plays `accLock` and the target impulse plays `accLockTarget`, which is the same tones and noise without the crushed sweeps (recipes in `presentation/soundConstants.ts`), at most one sound a frame, however many sources a wildcard names; a Throw that was never typed (a replayed command slot) plays none. Boss Blades in flight do not glitch (their `immuneId` is not the player). `commands/accPreview.ts` reads the draft through `commands/executors/accTargets.ts`, the same source and target lookup `AccCommandExecutor` uses. `presentation/ThrowGlitchView.ts` gives each sprite its own `ThrowGlitchFilterController` in the sprite's `filters.external` list, which works in screen space, so a weapon's spin or flip does not turn the line. The shader is in `ThrowGlitchFilterRenderNode.ts`, registered through `filterRenderNodeRegistry.ts`; all tuning values are in `presentation/throwGlitchConstants.ts`. `GameScene` only wires it, and its `ALLOW_MOUSE_TARGET` (currently `false`) switches `$mouse` for both the command and the preview.

### Command Input Behavior

- **Case and Digit Enforcement**: Typing printable characters while pressing Shift is converted to lowercase in `InlineCommandInputView`, preventing accidental uppercase input when holding Shift to enter Command Mode. Number-row and Numpad keys pressed with Shift resolve to digits `0`–`9` from their physical key codes or the standard US shifted-digit symbol fallback. All room object and exit labels must not contain uppercase letters.
- **Tab Completion**: Tab completes registered commands, discovered room entries, and the player character's label (`hacker`). Argument positions (after command name and whitespace) complete room entries (including `hacker`) without command name collisions. Unique matches append a trailing space; ambiguous matches complete the common prefix. Whenever a completion suffix is available at the end of the active token, `InlineCommandInputView` renders it inline in `COLOR_DIM` starting at the cursor (shifting any trailing text right), with the first completion character inside the block cursor rendered in inversed `FIELD_COLOR`.
- **Discovery Gate**: In gameplay, all visible room objects are discovered and display their labels by default, making them available to autocomplete from the start; the player character is always discovered. Utility functions and domain state retain discovery tracking for tooling.
- **History & Editing**: `Ctrl+Backspace` deletes previous word; `Up`/`Down` navigates command history (down past newest restores draft).

### Application Session & Command Pipeline

`GameSession` orchestrates `WorldState`, input mode, player actions, command execution, and simulation ticks.

Synchronous submission pipeline:
1. `VirtualCommandParser`: Parses raw input into command, options, arguments.
2. `RegisteredCommandRegistry`: Resolves command name against allow-list.
3. `CommandRequirementChecker`: Validates requirements against world state.
4. `CommandExecutor`: Synchronously updates domain state. It receives an optional `CommandContext` (`commands/CommandContext.ts`), input facts that are not world state; today only `mouse`, the cursor in Room coordinates. `GameScene` tracks the last `pointermove` world point and passes it through `GameSession.submitCommand(raw, { mouse })`; it is `undefined` until the cursor has moved over the game.
5. `CommandResult`: Emits object-attached or general feedback.

### World and Process Model

- `WorldState`: Root aggregate for rooms, world objects, active process instances, current room, simulation tick, outcome, and command history.
- `Room`: Enterable area owning exits.
- `WorldObject`: Domain entity with identity, room ID, metadata, behavior rules, and runtime state. Roles include `player`, `enemy` (hostile characters such as guards), `weapon`, and `object` (such as environmental world objects like `boulder`; its `BoulderProcess` has no behavior of its own, thrown flight is owned by the engine).
- `BehaviorRule`: Maps object condition to `ProcessDefinition`.
- `VirtualWorldPathResolver`: Resolves virtual command paths to room/object IDs (no host filesystem access).

### Simulation Time

`RealtimeSimulationClock` scales Phaser frame delta by active Time Scale (max 250 ms real delta clamped per frame). `TickSimulationEngine` accumulates game delta into fixed 60 Hz ticks. `GameSession.getRenderPosition` interpolates object positions between ticks for smooth visual rendering decoupled from tick rate. Each tick runs the object processes (they only apply Forces), then `MvDrive.drive`, the physics step, the `afterPhysics` hooks, contacts and `MvDrive.settle` (see Physics step).

### Combat and Collision

Characters start with 100 Health. Weapon definitions scale cooldowns with simulation time:

| Weapon | Damage | Cooldown | Reach | Notes |
|---|:---:|:---:|:---:|---|
| Unarmed | 10 | 0.5s | 5 px | Default when unarmed |
| Dagger | 35 | 0.5s | 10 px + configured attack distance | Single-target |
| Guard | 40 | 1.0s | 10 px | Hostile guard attack; a guard's own `strikeDamage` (`RoomObjectConfig`, kept in `CharacterState`, passed through the Level Editor and `roomSerializer`) overrides the 40. `room`'s three guards use 40, the same as the default (and 200 Health; the Guard prefab defaults to 200 Health, tutorial and home-area guards set their own); tutorial2's sentry and tutorial3's runner use 100 to defeat the 100-Health Player Character in one hit. The Boss keeps its own 40 Strike Damage. |

Attacks damage the nearest character within Reach (bounding-box gap). A Dagger adds its equipped item's `weaponAttackDistance` to its base Reach, using the same configured distance as the visual extension. `CombatService.attack` skips Hostile targets (`isHostileRole` in `domain/CharacterState.ts`: roles `enemy` and legacy `guard`) when the attacker is itself Hostile, so Guards and behavior-tree melee never hit each other; the Player Character's attack still picks any character. When `commitOnMiss: true` is passed (used by enemy melee wind-ups via `simulation/room/MeleePreAttack.ts`), a swing whose target dodged out of Reach still returns `'missed'`, increments `attackSequence` (playing `'guard-attack'` / `'guard-recover'`), and triggers the weapon's cooldown. Arrow hits are not filtered for Guards, so an Archer can still hurt Guards (archer arrows pass through other archers only). Items (including Dagger) are automatically picked up when within `PICKUP_REACH = 10` px; both actions mark undiscovered targets discovered. Hitboxes scale proportionally via `scaleX`/`scaleY` from base dimensions (`CHARACTER_SIZE` 110×160, `DAGGER_SIZE` 72×72, `BOULDER_SIZE` 120×120); Reach and pick-up gaps are measured to a circle's edge for circle colliders.

#### Enemy Pre-Attack Wind-Ups & Timing (`content/enemyAttackConstants.ts`)

All enemy pre-attack wind-up durations (game-time ms, slowed proportionally by Command Mode's `0.25x` time scale) are centralized in `ENEMY_PRE_ATTACK_CONFIG` in `src/game/content/enemyAttackConstants.ts` for human adjustment (`guardMeleeMs`, `archerShotMs`, `bossMeleeMs`, `bossVolleyMs`, `bossDashMs`, `behaviorTreeChargeMs`; `0` disables wind-up for that attack):
- **Normal melee has no wind-up**: `guardMeleeMs` and `bossMeleeMs` are `0`, so a Guard, the Boss's chase melee and BT `melee_attack` (which uses `guardMeleeMs`) strike on the first tick the target is in Reach with the attack off cooldown; the swing still commits on a miss. Only the Boss's volley/retreat, the BT `charge_attack` and the Archer's bow draw keep a wind-up. Raising either constant restores the wind-up described next. The BT `charge_attack` dash strikes only once the target is within Reach.
- **Guard (`GuardResponseProcess`) & Boss melee (`BossProcess.chase`) & BT melee (`BehaviorTreeEvaluator`)**: share `stepMeleePreAttack` (`simulation/room/MeleePreAttack.ts`), setting `preAttacking = true` and braking while counting down `preAttackRemainingMs` before committing to the strike (`commitOnMiss: true`). Knockback, defeat, or losing alert cancels wind-up via `resetMeleePreAttack`.
- **Archer (`ArcherProcess`)**: sets `preAttacking = true` during bow draw (`archerShotMs`) before loosing an arrow; leaving `rangePx` or becoming inactive cancels the draw.
- **Boss (`BossProcess`)**: also sets `preAttacking = true` during `volley` wind-up (`bossVolleyMs` / `BOSS_CONFIG.volleyWindUpMs`) before wave 1 fires, and during `retreat` (`bossDashMs` / `BOSS_CONFIG.retreatMs`) before dashing.
- **Presentation (`PhaserRoomView`)**: renders `'guard-pre-attack'` (`characters/guard/pre-attack.png`) when `preAttacking` is true for Guards and Bosses (with `BOSS_TINT`), and `'archer-pre-attack'` (`characters/archer/pre-attack.png`) for Archers.

#### Collider Tags and Impact Damage

Each World Object carries `metadata.colliderTags` (typed in `domain/ColliderTag.ts`), set from `role` when the object is built by `createInitialWorldState` (`defaultColliderTags`): a `weapon` role gets `{ class: 'weapon', impactDamageRate: 0.05 }`, `player`/`enemy` get `{ class: 'character' }`, and `object` (the boulder) gets `{ class: 'obstacle' }`. A Target Dummy (`kind: 'dummy'`, role `object`) is built with `{ class: 'target' }` by `createTargetDummy` instead (see Target Dummy below). The tags are not stored in `room.ts` and no editor edits them. The Level Editor keeps `maxHealth` for every object that has one (Target Dummy included), so an F2 round trip does not fall back to the default `MAX_HEALTH`.

The `target` and `floor` classes are in none of these pairs, and `isSolidTagged(tags)` is false for them, so walls do not stop them either.

`collidesPhysically(a, b)` (and `rolesCollide` for roles, used by the Level Editor) is the table of which tag classes push each other apart: Character–Character, Character–Obstacle, Obstacle–Obstacle and Weapon–Obstacle. A Weapon passes through Characters and other Weapons, so the Impact Damage trigger below still fires. Trigger rules and physical Collisions are separate: a touch can be both.

`simulation/ContactResolver.ts` visits every object in the current room that has `thrown` set, finds the other objects it overlaps (`CollisionWorld.gap === 0`), and runs the `ContactRule` registered for the pair of tag classes. The single rule, `weaponHitsCharacter`:
- Applies only while the weapon is in flight (`thrown` set); a held or resting dagger never hurts.
- Deals `impactDamageRate × |velocity|` (velocity in game-time px/s, so Time Scale does not change it) to each alive Character or Target Dummy (rules `weaponHitsCharacter` and `weaponHitsTarget`, sharing `applyImpactDamage`), unless that target took Impact Damage within the Impact Cooldown: `IMPACT_COOLDOWN_MS` 500 ms of game time (`ceil(500 / SIMULATION_TICK_MS)` = 30 ticks, so Command Mode's slower time stretches it). The target stores `lastImpactTick` and the rule compares it with `simulationTick` (passed to rules in a `ContactContext`), so the same target can take damage again within one Throw, and a new `acc` does not reset it (ADR 0015, superseding the once-per-Throw rule of ADR 0008). A touch with zero damage starts no cooldown. Health stays fractional and a target is defeated at Health ≤ 0.
- Is a trigger: the weapon keeps flying and the Character is not marked discovered. When the player throws a Weapon or Blade via `acc`, `immuneId` is set to `'player'` so the thrower is spared by `applyImpactDamage` (direct `ContactResolver` calls without `immuneId` still hurt any Character).
- Thrown Characters and the boulder carry no weapon tag, so they hurt nobody. A Weapon whose Throw has ended (it hit an Obstacle) hurts nobody either.

After the rules run, `applyPlayerDefeat` (`domain/PlayerDefeat.ts`) sets `game-over` if the Player Character was defeated; the guard's attack uses the same function. `TickSimulationEngine` takes the resolver through its options; the Speed Editor passes `contactResolver: null`, so contacts are off there.

#### Physics step (`simulation/PhysicsWorld.ts`)

Every body of the current room (an object with `x/y/width/height`, alive, not a held Weapon) is moved only by Forces. Processes call `applyForce(obj, fx, fy)`, which adds to `forceX/forceY` in the object state; `PhysicsWorld.step` consumes and clears them each tick:

1. **integrate**: `v + F ÷ mass × dt` is capped at `max(max_velocity, the speed before the Force)`, then multiplied by `max(0, 1 − (drag + friction) × dt)`; ground `friction` is left out while the body has `thrown` set. `max_velocity` only limits what a Force can add, so speed given by a Collision is kept. A body with no Force this tick and `|v| < min_velocity` is set to rest. A body with `frozen` set (an arriving Throw) is skipped for the tick.
2. **separate**: bodies that collide physically and already overlap are pushed apart along the shallowest axis (along the contact normal when a circle is involved); only one of each pair moves (the one with a Force or velocity, else the lighter one).
3. **move**: each body moves by `v × dt` through `resolveMovement` against the bodies it collides with and the room bounds (`Room.bounds`). Bounds clamp the position and zero the speed into the edge, with no bounce. A body tagged `weapon` has no bounds (`boundsFor`): it flies out of the room and crossing the edge clamps nothing and calls no wall listener (ADR 0016); walls still stop it.
4. **collide**: each touching pair that is approaching exchanges motion with `resolveCollision` (`domain/CollisionResponse.ts`) and the `onCollision` listeners are called with `{ a, b, normal, closingSpeed }`.

A Collision exchanges motion along the contact normal (`contactNormal`): the normal of the face two boxes meet on (ADR 0018), or the circle's surface normal when either body is a circle. The restitution is the product of both bodies' (`restitution`, default 0.5). A body at rest that would gain less than `min_collide_move_velocity` (50 px/s) counts as infinitely heavy and the mover bounces off it with `−e × v`. Tangential speed is unchanged. Walking bodies take part: a player or guard that runs into the boulder pushes it if the impact is fast enough, while leaning on it from standstill does not move it.

**Walking and pursuit** only apply Forces, and every drive only works up to its own top speed: a body knocked beyond `maxSpeed` (or a guard's `speed`) is not braked, turned around or pushed further, so drag and friction alone slow it until it is back below. `accelerateToward` also makes up for drag and friction so a drive reaches its target speed, and a `null` target leaves an axis alone. `simulation/Drive.ts` has `accelerateToward(obj, targetVx, targetVy, maxAcceleration, tickMs)` (Force = mass × the velocity change that drag leaves at the target, limited to `maxAcceleration × dt`, so mass does not change walking speed), `steerToward`/`steerAway`, and `GUARD_ACCELERATION` (2500 px/s²). The player process (`walkingChange`) accelerates towards `input × maxSpeed` with `acceleration`/`turnaroundAcceleration`, brakes with `frictionAcceleration` without input (both only below `maxSpeed`), and leaves a speed beyond `maxSpeed` (a push) alone. Guards and behavior-tree actions steer at `speed` (times the node's multiplier) and slow down to stop at their reach; idle guards brake (`brake`, also only below their `speed`). A Thrown Character does not walk: `accelerateToward` applies no Force while `thrown` is set, so no walking, pursuit or braking drive fights the `acc` pull, and the player's movement keys neither steer nor turn them. Drives resume once the Throw ends.

**Pursuit pathfinding**: a chasing Guard (`GuardResponseProcess`) and the Behavior Tree's `chase_player` action move through `pursue` (`simulation/Pursuit.ts`), which every tick asks `findPathWaypoint` (`domain/PathFinding.ts`) where to head and steers there with `steerToward`. The pathfinder is A* over a 20 px grid of the positions the pursuer's centre can take inside the room bounds (8 directions, no corner cutting), with each blocker grown by the pursuer's half size; blockers are the room's walls and its Obstacle-tagged objects (boulders, crates, treated as boxes), not other Characters. The waypoint is the furthest point of the path reachable in a straight line, so with nothing in the way it is the target itself (and only then does the stop distance apply). A target hugging a blocker is approached through the nearest free cell. With no path at all the pursuer heads straight for the target. Nothing is cached. The Boss does not use it. A Guard walking round a blocker can cross an Archer's line of fire and be hurt by its arrows.

The processes' `afterPhysics` hooks (run by `TickSimulationEngine` after the step) do what depends on the new positions: the player picks up weapons and detects the exit, and a held Weapon follows its holder.

#### Throw (`acc`)

`acc` stores `thrown: { targetX, targetY, targetObjectId }` and leaves velocity alone (starts at rest; a re-`acc` keeps the current velocity). `simulation/MvDrive.ts` then, per tick and per Thrown object (alive, in the current room):

- **drive** (before the physics step): tracks a moving target object's position; if the distance to the target centre is ≤ `max(speed × dt, ARRIVAL_RADIUS = 10 px)` the object is placed on the target and `frozen` for the tick (`thrown.arrived`), otherwise it applies a Force of `mass × mv_acceleration` towards the target, so objects of any mass speed up alike.
- **wall / room edge** (physics `onWallHit`): a Wall hit or a room-bounds clamp ends the Throw too, so a target outside the room cannot pin the object to the edge (ADR 0014). A Weapon is not held by the room edge, so only a Wall ends its Throw that way (ADR 0016), and a `thrown` Weapon that hits a Wall is marked `pendingDestroy` and destroyed in `settle`.
- **collision** (physics listener): the first Collision of a Thrown object ends its Throw: `thrown` is cleared, the speed is kept and no more Force is applied, so the physics step carries it on. Colliding with the target object itself marks it discovered; colliding with any other object does not. A Throw that would Collide first therefore never reaches its target. A `thrown` Weapon that collides with any active non-`floor` object other than `player`/enemies (or with its `acc` target) is destroyed (after that tick's contacts/damage).
- **settle** (after contacts): an arrived object gets `vx = vy = 0`, `thrown = null` and its target marked discovered; a Weapon that arrived at any target other than `player` (an object such as a pressure plate, `$mouse` or an Exit) is marked `pendingDestroy` (`shouldDestroyWeaponOnArrival`). Contacts therefore see the speed the object arrived with. Then every object in the room with `pendingDestroy` or `isSpent` (`mvLimit` 0 with no Throw in flight) is destroyed.
- Weapons collide only with Obstacles, so a thrown Weapon flies through Characters (and can hurt them) but stops its Throw against the boulder.
- When thrown while equipped, a weapon is marked as unequipped only once it exits pickup reach (`PICKUP_REACH = 10` px) from its holder in `afterPhysics`. While still within reach, it accelerates and flies freely via physics without snapping to the holder or being immediately re-picked up; a dagger in flight that comes within reach of an unarmed player is picked up in that tick's `afterPhysics`.

Parameters: `mv_acceleration` 5000 px/s² (`commands/mvConstants.ts`, `GAME_MV_CONFIG`). Physics defaults (`simulation/physicsConstants.ts`, `GAME_PHYSICS_CONFIG`): `drag` 0.5 /s, `friction` 1 /s, `mass` 1, `max_velocity` 1000 px/s, `restitution` 0.5, `min_velocity` 5 px/s, `min_collide_move_velocity` 50 px/s. An object may set its own `drag`, `friction`, `mass`, `max_velocity` and `restitution` at the top level of its state (also `RoomObjectConfig`); unset fields fall back to the defaults at use time (`domain/PhysicsAttr.ts`, `resolvePhysicsAttr`). Only `mass ≥ 0.001` is enforced; other values are unrestricted (a `max_velocity` or `mv_acceleration` of 0 leaves the object unable to arrive, and there is no flight timeout).

#### Mv Limit and destroyed objects (`domain/MvLimit.ts`, ADR 0016)

Each World Object may carry `mvLimit` in its state: how many more times it can be the source of an `acc` Throw, `-1` for no limit (the default for all roles via `defaultMvLimit`, including Weapons). Weapons are instead destroyed when `acc`-thrown (`thrown` set) and they hit a Wall or collide/overlap with any active non-`floor` object except `player` and enemies, or with their `acc` target (`shouldDestroyThrownWeaponOnObject`, evaluated in `MvDrive` and `ContactResolver`); Arriving at any `acc` target other than `player` also destroys it, whether an object (whatever its collider), `$mouse` or an Exit (`shouldDestroyWeaponOnArrival`, in `MvDrive.settle` and zero-distance `AccCommandExecutor`), so `acc dagger plate` or `acc dagger $mouse` uses up the dagger; arriving at `player`, or passing over non-target `floor` objects or `player`/enemies on the way, leaves the Weapon intact. Boss Blades (`kind: 'blade'`, `role: 'object'`) still set `mvLimit: 1`. `createRoomObject` sets `mvLimit` through `placedBodyState` from `RoomObjectConfig.mvLimit`, else `defaultMvLimit(obj.role)`. A prefab may carry `mvLimit` (copied by `applyPrefabToObject`), the serializers write it only when set, and `LevelEditorScene` keeps it through spawn, sync and undo, but the inspector has no field for it.

- **`acc`** (`AccCommandExecutor`) calls `spendMvLimit` for each source before starting its Throw: unlimited, nothing changes; `mvLimit` > 0, it is decremented and the Throw starts; `mvLimit` 0, the source is destroyed and not thrown. The feedback lists `Threw a, b to target.` and, separately, `<names> is/are used up.`. `mv` is hidden in the game and its retained executor only renames; a rename spends nothing. A Throw of distance 0 counts as a throw.
- **`MvDrive.settle`** destroys objects with `isSpent` (`mvLimit` 0, alive, no `thrown`), so a Throw that ends by arriving, a Collision or a wall takes the object with it, after that tick's contacts.
- **`destroyWorldObject`** sets `destroyed: true`, `alive: false`, `thrown: null`, zero velocity, and clears `equippedBy` and the holder's `weaponId`. A destroyed object is not drawn (`alive` false), is skipped by `PickUpService`, and `findObjectInRoom`, wildcard sources and `getRoomDirectoryEntries` (so Tab completion) leave it out, so unlike a defeated Character its name is free again.

### Walls, Crates, Pressure Plates and Archers

**Walls** (`Room.walls`, boxes by centre and size; `wallFromEdges(left, top, right, bottom)` in `domain/Room.ts`) are room geometry, not World Objects: they are not listed, named or moved. `PhysicsWorld` adds them as immovable obstacles for every body except floor objects (plates), Target Dummies and untagged ones (arrows): bodies resolve against them like other obstacles and slide along them, lose their speed into a wall with no bounce, and a body found overlapping one is pushed straight out in `separate`. Running into a wall calls the `onWallHit` listeners; `MvDrive` ends the Throw there (nothing is discovered). `PhaserRoomView.drawWalls` draws the current room's walls as stone blocks (dark outline, lit top edge, mortar lines) once per room.

**Crate** (`kind: 'crate'`, `roomPieces.crate`): an Obstacle with an 80×80 box collider, `mass` 3 and `friction` 5, light enough to shove by walking into it and to throw with `acc`, and heavy enough to press a plate.

**Pressure plate** (`kind: 'plate'`, `roomPieces.plate`, `domain/PressurePlate.ts`): a World Object with a `floor` Collider Tag, so nothing collides with it, no behavior and an 80×80 box. `isPlatePressed` is true while an alive Character or an Obstacle that is not held overlaps it (Weapons are too light). It is drawn under everything (depth 2) with `plate` / `plate-pressed` textures chosen each frame. Plates are named (`acc crate plate` throws onto one) and discoverable.

**Archer** (`kind: 'archer'`, `roomPieces.archer`, an enemy using the guard sprite recoloured green with a bow, `characters/archer/idle.png` and `characters/archer/pre-attack.png`): `speed` 0, `mass` 1000, 100 Health, behavior `ArcherProcess` (`simulation/room/RangedProcesses.ts`) instead of the guard's. While the player is in its room and alive, within `rangePx` (1300, so room entrances stay safe) it faces the player and, every `cooldownMs` (1500 ms of game time, so Command Mode slows it), draws its bow (`preAttacking = true` for `ENEMY_PRE_ATTACK_CONFIG.archerShotMs`, rendering `'archer-pre-attack'`) before loosing the next idle arrow from 40 px in front of it, aimed at the player's centre at `arrowSpeed` (1000 px/s). `createRoomObjects` gives each archer `arrowsPerArcher` (3) arrows, ids `<archer>arrow1..3`, listed in its `arrowIds` (`content/archerConstants.ts` holds the tuning).

**Arrows** are World Objects (`kind: 'arrow'`, no Collider Tags) that are `alive` only in flight and Destroyed (`destroyed: true`, so neither drawn nor listed nor named) otherwise; an archer's arrows are named `arrow1..3` (`arrowNamesFor`), so a flying arrow is labelled, listed, Tab-completed and can be the source of `acc` (several archers' arrows share names: a literal name resolves to one, `arrow*` to all). An `acc`-ed arrow (`thrown` set; ADR 0019) is flown by the Throw instead: on its first thrown tick `ArrowFlightProcess` hands its flight speed to `vx`/`vy`, sets `redirected` and makes the player its `shooterId`, so it passes through the player and can hit its own archer; every tick it still checks its tip for walls, the room edge, Obstacles and Characters, and once the Throw ends without a hit it lands. Landing (a hit, a wall, the edge, range or the end of a Throw) Destroys the arrow (`destroyWorldObject`) until its archer looses it again, which resets `shooterId`, `redirected` and `vx`/`vy`. Otherwise `ArrowFlightProcess` moves them by `flightVx/flightVy` outside the physics step, in sub-steps no longer than the arrow tip (10 px) with a hit check after each, so a fast arrow cannot skip a thin wall or a Character's edge. A 10×10 square at the tip stops the arrow at the first wall, room edge, Obstacle (crate, boulder) or Character other than its archer. A Character it hits loses `arrowDamage` (35) Health, with the usual damage feedback, and may be defeated. Until the player throws it, an archer's arrow passes through every other archer (`kind: 'archer'`), so archers in a line do not shoot each other, but it still hits guards in its way; a thrown arrow hurts any Character but the player. Archers aim ahead of a walking player (`aimPoint`, `ARCHER_CONFIG.leadsWalkingTarget`): by the player's velocity over the arrow's flight time, worked out twice; a player in a Throw is aimed at where they are, so a Throw outruns the shot. Arrows are drawn rotated to `angle` (along `vx`/`vy` once thrown) and labelled with their name while they fly.

### Collisionbox & Collision Resolution

Every world object, weapons included, has a domain-owned `collisionBox` (`width`, `height`) and physical footprint; a Weapon's defaults to its scaled `DAGGER_SIZE` and `colliderWidth`/`colliderHeight` in `room.ts` override it. Which pairs actually collide is decided by the Collider Tags (see above). A held Weapon and a defeated Character take no part in the physics.

**Collider shape** (ADR 0011): a collider is a `box` (default) or a `circle`. `RoomObjectConfig.colliderShape: 'circle'` makes `createInitialWorldState` store `shape: 'circle'` in the object state and use `colliderWidth` as the diameter (`computeColliderSize`; `width = height = colliderHeight = diameter`). Box objects store no `shape`. In Room 1 only the boulder is a circle (diameter 128, the visible rock in its 154 px sprite). `Box` (in `domain/CollisionWorld.ts`) carries the optional `shape`, and `boxFromState(state)` is how every caller (physics, combat, pick-up, room processes, behavior trees) builds one, so the shape is never dropped.

`ShapeCollisionWorld` provides `overlaps(a, b)`, `gap`, `contactNormal`, `clampToBounds` and `resolveMovement(currentBox, targetBox, obstacles, bounds)`, which `PhysicsWorld` uses to guarantee that bodies that collide never overlap each other. `contactOf(a, b)` returns `{ normal, distance }` for any pair (signed: positive is the gap, negative the overlap depth; circle–circle, circle–box including a centre inside the box, and box–box).
- **Box with box**: unchanged AABB rules. Movement is resolved axis-by-axis against the other bodies, sliding along edges; overlap is strict, gap is the edge-gap distance, and the Collision normal is that of the face they meet on: along the separating axis, or the shallower one if they overlap; boxes meeting only corner to corner use the line between centres (ADR 0018). Walls use the same normal.
- **Any pair with a circle**: the body moves to its target (after axis-by-axis resolution against plain boxes, if the mover is a box), then is pushed out of each circle-involved obstacle along the contact normal (up to four passes), so it slides around the curve. It may not move deeper into an obstacle it already overlapped at the start of the step. Room bounds clamp a circle by its bounding square. A final check falls back to keeping only the x or only the y move, or not moving, so a step never ends inside something it was clear of.
- Processes no longer resolve movement themselves.
- In `LevelEditorScene`, each non-weapon world object displays a visual green collider matching its physical dimensions: a rectangle for boxes, a circle (`Phaser.GameObjects.Ellipse`) for circle colliders. Non-weapon collisionboxes are directly editable via handle dragging (green handle at bottom-right of the collider box), inspector panel dimension controls (`box_w`, `box_h`), scale buttons (`BOX +` / `BOX -`), and hotkeys (`[` / `]`). Dragging, nudging, scaling, collider resizing, and spawning refuse positions where two objects that collide physically (`rolesCollide`) would overlap, using the same shape-aware overlap as the game (`wouldOverlapAnyEditorObject`), so a Dagger can sit over a Guard but not over the boulder. A circle collider's width and height are one diameter: `box_w`, `box_h`, the prompts, `BOX +`/`BOX -`, `[`/`]` and the handle drag change both together. `SAVE TO ROOM.TS` writes `colliderShape` for circles, and undoing a despawn restores the shape. When the collider is about as large as the sprite, the yellow scale handle overlaps the green collider handle and takes the drag. Weapon collider boxes are not editable in the editor yet.
- In `room.ts`, all starting world object positions are arranged without overlap of objects that collide.

### Prefabs and In-Level Prefab Mode

The Prefab system (`domain/Prefab.ts`, `content/prefabRegistry.ts`, `scenes/prefabModeController.ts`) models Unity's prefab workflow: master template assets (`guard`, `dagger`, `boulder`, `crate`, `plate`, `archer`, `dummy`, `player`) whose modifications propagate to all instantiated instances across game rooms.

- **In-Level Preview**: Prefab Mode operates directly within `LevelEditorScene`. Instead of an isolated stage, the active open room remains fully visible as the preview canvas.
- **Instance Synchronization**: Modifying any template property (dimensions, collider dimensions, collider shape, health, speed, physics attributes) or dragging the scale/collider handle on any instance in the room simultaneously updates all sibling instances of that prefab in the open room in real time.
- **Cross-Room Propagation**: `propagatePrefabChanges` updates matching instances across all rooms in `roomRegistry` (`room`, `tutorialRooms`, `homeArea`), preserving individual instance coordinates (`x`, `y`), `id`, `roomId`, and custom names.
- **Persistence to Disk**: Prefab modifications are serialized and saved directly to `src/game/domain/Prefab.ts` (`DEFAULT_PREFABS`) via `/api/save-prefabs` using the `[SAVE PREFABS]` banner button or automatically when invoking `SAVE TO ROOM.TS` in `LevelEditorScene`.
- **Access via Buttons**: Entered from `LevelEditorScene` via the `[PREFABS]` toolbar button or the `[PREFAB: <NAME>]` button in the inspector when an instance is selected; exited via `[EXIT PREFAB]`.

### Rooms, Exits and Tutorial

The game (`createGameWorldState`, `content/tutorialRooms.ts`) is a chain of rooms (`ACTIVE_ROOM_IDS` in `content/roomSequence.ts`; Exits are rechained by that order): `tutorial1` → `tutorial2` → `fetch` → `pierce` → `storage` → `lane` → `tutorial5` → `swarm` → `reflect` → `gate` → `arena`. `tutorial3`, `tutorial4` (taught `$mouse`, which `GameScene` turns off with `ALLOW_MOUSE_TARGET = false`), `wheel`, `room`, `yard` and `unused_tut4` are in `UNUSED_ROOM_IDS` (wheel, room and yard are disabled for now; their definitions and tests stay, and `homeArea.test.ts` starts each room directly so yard's tests still run). Prefab propagation reaches active rooms only, so the prefab tests use `gate`'s guards. Only rooms that introduce a command show a hint (tutorial1, tutorial2, fetch, tutorial5, swarm; yard keeps its Room Reset hint); pierce, wheel and reflect teach by their layout. The chain teaches everything the warden fight needs before the arena: the dash is left for the warden itself to teach (its retreat is the warning); arena's Exit to `end` (a room the game does not build) ends the game. In the game room's Exit leads to `arena` instead; `createInitialWorldState` (the room-only world) still ends the game at room's Exit. `content/roomPieces.ts` holds the object presets (`dagger`, `boulder`, `guard`, `crate`, `plate`, `archer`, `boss`, `targetDummy`) and `buildRooms`, which turns `RoomDefinition`s (id, optional `hint`, `goal`, `objects`, optional `walls`, `exit`) into Rooms. `GameScene` plays this world; `createInitialWorldState` still builds room on its own, which the editors, editor sessions and most tests use, and `createRoomSession` takes an optional `worldState`. The Player Character exists once, starts in `tutorial1` with room's player configuration, and every object id is unique across rooms (objects show their `name`, so each room can have its own `dagger` or `guard`).

`Room` carries optional `entry` (where the player appears), `hint` (on-screen teaching text), `goal` (HUD objective) and `restoresHealth` (entering refills the Player Character's Health; on for every room here). A `RoomExit` may have `requires`, one requirement or a list that must all hold (`{ kind: 'defeat', objectIds }`, open once each listed object is defeated or gone; `{ kind: 'discover-all' }`, open once every discoverable object in the room is discovered; `{ kind: 'pressed', plateIds }`, open while every listed pressure plate is pressed, so it locks again when one is released) `endsGame` (going through sets `currentRoomId` to the target and `outcome = 'congratulations'`; room's Exit to `end`, in both `createInitialWorldState` and `createGameWorldState`) and `hiddenUntilOpen` (a Hidden Exit: `isExitVisible` / `visibleExitsOf` are false until `isExitOpen`; it is not drawn, and is left out of the room listing and Tab completion while hidden, so `acc x end` cannot target it until it opens). A `RoomDefinition` exit may also set `x`/`y` (default: the right wall). `domain/RoomTravel.ts` holds the rules: `EXIT_ZONE_SIZE` 60×160 centred on the Exit, `isExitOpen`, `exitLockReason`, `isPlayerAtExit(state, exit, reach)` and `travelThroughExit`. Travelling moves the player's id between the rooms' `objectIds`, sets its `roomId` (`WorldObject.roomId` is mutable only for this), places it at the target's `entry`, zeroes its velocity, Forces and Throw, refills Health if the room `restoresHealth`, and sets `currentRoomId`. A held Weapon does not travel: it is dropped where the player stood and stays in the room being left, as files stay in their directory.

An open Exit is used by walking the Player Character into its zone (`PlayerMovementProcess.afterPhysics`). Walking into a locked Exit does nothing. `travelThroughExit` brings the player in just inside the opposite wall of the target room (ADR 0018): `exitSideOf` names the wall an Exit is on (the nearest edge of the room's bounds), and `edgeEntryOf` puts the player `EDGE_ENTRY_INSET` px past their half-size inside the opposite wall, at the same y for a side wall (same x for top or bottom), clamped into the room. The player keeps `vx`/`vy`, so momentum carries on into the room; the held Weapon is still dropped. Where that spot overlaps one of the target room's walls, or the room has no bounds, the player comes in at the room's `entry` (or 150 px inside the left edge) instead. The result reports the `side`. Processes (player, dagger, guard, behavior trees) run only for objects in the current room. `PhaserRoomView` draws each Exit of the current room as a doorway cut through the wall on its side (`presentation/drawDoorway.ts`, `DOORWAY_SPAN` 168 px along the wall): floor running out through the masonry rim with stone jambs, a teal chevron on the floor when open, red bars across the gap and the label `<room>\nLOCKED` when locked, label kept inside the right wall. Every Exit elsewhere that leads into the current room gets an open doorway on the opposite wall at the same place (`entrancesOf`), so two neighbouring rooms line up.

**Room scroll** (`presentation/RoomScrollTransition.ts`, ADR 0018): when `GameScene` sees the current room change and an Exit of the previous room leads into the new one (`beginRoomScroll`), it stops updating the session for `ROOM_SCROLL_MS` (550 ms) and scrolls the screen. A second `PhaserRoomView` mounts the room being left (the world with `currentRoomId` set back to it) and a second camera draws it, first in camera order and filling the screen with the background; the main camera draws the room being entered over it with a transparent background, so the player stays on top where the rooms meet. Both cameras keep the main camera's scroll plus an offset from `scrollOffsetsAt` (ease-in-out, `roomScrollDistance()` apart: the floor plus both 20 px rims horizontally), so the two doorways meet and slide across together. The player sprite is carried from where they were drawn in the old room (shifted one room over) to where they came in, and the UI-camera labels of the new room (object names, door labels) are shifted with it, the player's label following the player. When the scroll ends, the second view and camera are destroyed and the main camera's scroll, background and the labels are put back. Loads, resets and the start of the game keep the instant cut. `TickSimulationEngine.renderPosition` draws a body at its new position without interpolating when it moved more than 300 px in a tick, so entering a room does not slide the player across the screen.

**Room ambience** (`presentation/RoomAmbienceView.ts`, drawing only, owned by `GameScene`): `mount` adds four layers on the main camera and `update` (after `roomView.update`, with game time, so it slows in Command Mode) redraws them. **Floor marks** (`presentation/floorMarks.ts`, depth 0.5, redrawn only when the room changes): cracks, moss, bones, a drain grate and faint teal circuit traces at right angles, placed by `floorMarksFor(roomId)` with a seeded generator (`seededRandom`, `hashString`), so a room always looks the same; they stay on the floor below the north wall and are never obstacles. **Shadows** (depth 2.5, under sprites): a soft ellipse at the foot of every visible player, enemy and object sprite (not plates, arrows or blades), sized from the sprite the room view drew (`getObjectDisplay`). **Air** (depth 6): each wall sconce (`torchFlames()` in `drawRoomBackdrop.ts`) gets a pool of warm light from stacked ellipses whose size follows `torchFlicker` (out-of-step sine waves) and gives off embers (`EMBER_CONFIG`, `stepEmbers`) that rise, wobble and burn out at the top of the wall; `DUST_COUNT` specks drift and twinkle across the room. **Vignette** (depth 7): a full-screen canvas texture (`room-vignette`, a radial gradient to 50% black in the corners), fixed to the camera. Labels and the HUD are on the UI camera, so the vignette does not darken them. During a room scroll the layers are not updated and slide with the room being entered.

| Room | Teaches | Contents | Exit opens when |
|---|---|---|---|
| `tutorial1` | WASD, pick-up, J attack (hint says J) | dagger, `dummy` (passive, 60 Health) | the dummy is defeated |
| `tutorial2` | `acc` throws | dagger, `sentry` guard (30 Health, 100 Strike Damage, does not walk) | the sentry is defeated |
| `tutorial3` (unused) | Command Mode slows time | dagger, `runner` guard (speed 380, 30 Health, 100 Strike Damage) | the runner is defeated |
| `tutorial4` (unused) | `acc` towards the mouse (`$mouse`) | a boulder plugging the only gap in a dividing wall | always open |
| `fetch` | Throwing at a target that moves, and at yourself (`acc boulder hacker`) | a boulder below a wall that splits the room, its plate high on the other side; see Fetch and Pierce below | the plate is pressed |
| `pierce` | A thrown dagger flies through what it is not aimed at | three dummies in a row between the player and a dagger; see Fetch and Pierce below | all three dummies are defeated |
| `wheel` (unused for now) | Redirecting a dagger with several `acc` Throws | see Wheel below | the dummy is defeated (Locked Exit on the right wall) |
| `tutorial5` | Throwing yourself (`acc hacker <plate>`) | a gap between two walls (x 620–680 and 1240–1300, each with a doorway at y 300–430) covered by a line of six archers, three along the top and three along the bottom (`TUTORIAL5_ARCHERS`); plates `l` and `r` (arena places, `r` in front of the Exit). The walls keep both sides out of the archers' aim. Walking across is lethal (archers lead a walker); `acc hacker r` crosses unhurt (`TUTORIAL5_HINT`) | always open |
| `swarm` | The Wildcard (`acc knife* hacker`) | see Swarm and Reflect below | all four dummies are defeated |
| `reflect` | Throwing flying arrows back, all at once (`acc arrow* archer1`) | see Swarm and Reflect below | all three archers are defeated |

Enemies that never walk (`speed` 0) have `mass` 1000 so a bump cannot shove them (a speed of 0 gives no braking). A `passive` enemy (`RoomObjectConfig.passive`, stored in state) never chases or attacks. In the throwing rooms the player picks up the dagger and throws it with `acc dagger guard`; a thrown held Weapon can graze its thrower for a few points of Impact Damage as it leaves the hand. `content/tutorialRooms.test.ts` checks the whole chain order and tutorial1's and tutorial2's contents, and plays tutorial5: the near side is safe and no archer hits another, walking across costs Health, `acc hacker r` crosses unhurt.

**Home area** (`content/homeArea.ts`): four rooms after the tutorial with no hint banners except `yard`'s (`YARD_HINT`: "Stuck? Press R to reset the room, or press SPACE to open the menu.", naming the Room Reset and Pause Menu shortcuts, which the player first needs here); each room's layout poses one problem, and `gate` combines them.

| Room | Layout | Exit opens when |
|---|---|---|
| `storage` | two crates (`crate`, `crate2`), a plate, a shelf wall and a pillar | the plate is pressed (standing on it works, but leaving releases it: a crate has to stay on it) |
| `yard` | an archer across a yard of five stone pillars; a crate; a spear | the archer is defeated (the entrance is behind the middle pillar); with the crate between you and the archer, its arrows stop at the crate and the spear reaches across it. Each hit knocks the archer back, so the crate has to be pushed up again |
| `lane` | an archer sealed in a booth, shooting through a 70 px window above the plate; a boulder | the plate is pressed; the boulder is the only weight in reach, and on the plate it also plugs the window |
| `gate` | two guards (60 Health, speeds 190 and 120 so they arrive apart), an archer, a crate, a boulder, a plate, three pillars | the plate is pressed and both guards are defeated |

`content/homeArea.test.ts` plays each room through `GameSession` the intended way (shove the crate; `acc crate plate`; take cover and `acc dagger archer`; `acc boulder plate`, after which the walk under the window is safe; fight the guards from behind the right pillar, then `acc crate plate`), and checks that arrows that are not flying are kept out of commands.

**Swarm and Reflect** (`content/wildcardRooms.ts`, `SWARM_DEFINITION` and `REFLECT_DEFINITION` in `TUTORIAL_ROOMS`, after `lane`) teach the Wildcard the warden's Blades need. **swarm**: three knives (daggers named `knife1`–`knife3`, `swarmknife1..3`, x 1620) lie each 180 px behind a Target Dummy (`dummy1`–`dummy3`, x 1440, `SWARM_DUMMY_HEALTH` 30) at y 320/460/600 (below the hint banner). `acc knife* hacker` pulls all three to the player in one command and each cuts through the dummy in front of it; one knife at a time takes several commands. Hint: `SWARM_HINT`. **reflect**: three archers (`archer1`–`archer3`, `REFLECT_ARCHERS`) out of range of the entrance (archer1 comes into range a few steps in, the corner two further across), five stone pillars for cover (`REFLECT_PILLARS`), no weapon and no hint (the goal says there is no weapon; the arrows' labels show their names): the player sends the flying arrows back with `acc arrow* archer1` and so on (each hit 35). `content/wildcardRooms.test.ts` plays both and checks how a thrown arrow behaves.

### Arena, Boss and Blades

**Arena** (`content/arena.ts`, `ARENA_DEFINITION`, built by `createGameWorldState` after the home area; listed in the editor registry after `room`): the last room, with no hint and a bare floor: no walls, no boulder, so the Boss's dash and Blades are only stopped by the room's edge walls. It holds Excalibur (`arenaexcalibur`, the ordinary dagger renamed: same stats, sprite and Mv Limit), the Boss `warden` (1500, 365) and eight pressure plates, named `t`, `tr`, `r`, `br`, `b`, `bl`, `l`, `tl` (ids `arena<name>`; names must be lowercase, and `acc` matches them without regard to case, so `acc hacker TL` works), in the corners and the middle of each side, lying flat against the walls (centred 40 px, half a plate, in from the room bounds; `ARENA_PLATES`). The `r` plate lies under the Exit zone, which is fine: a plate is a `floor` object that nothing collides with. They have no behavior and no part in the Exit: they are places for the player to `acc` to. Its Exit is the right-wall Locked Exit to `end`, requiring `defeat warden`, with `endsGame`. The room-only world and `room` itself do not know the arena.

**Boss** (`kind: 'boss'`, role `enemy`, `roomPieces.boss`, tuning in `content/bossConstants.ts` `BOSS_CONFIG`): a guard sprite 1.5 times as big, tinted red by `PhaserRoomView`, 300 Health, mass 1000, Strike Damage 40, and `BossProcess` (`simulation/room/BossProcesses.ts`) instead of the guard's process (ADR 0017). Its state holds `bossMode`, `bossModeElapsedMs`, `chaseRemainingMs`, `phaseDiff`, `wavesFired`, `volleyRules`, the dash direction and its `bladeIds`. Modes, all in game time:
- `chase` (the default): pursues at 200 px/s and strikes like a guard. Every time it enters `chase` (including on entering the arena) `chaseRemainingMs` is cleared, and on its next chasing tick it is rolled uniformly in [`chaseMinMs`, `chaseMaxMs`] (5–15 s). It counts down only on ticks where the Boss could switch: chasing, not winding up a strike (`preAttacking`), not knocked back. When it runs out, `pickNextAttack` starts `volley` or `retreat` at even odds, except that `phaseDiff` (retreat-and-dash starts minus volley starts, `+1` / `-1` on each start) never goes beyond ±`maxPhaseDiff` (3): at +3 the volley is forced, at -3 the retreat. Both fields live in the Boss's state, so a rebuilt world (restart) resets them and leaving and re-entering the arena keeps them; a state without them (an older save) treats them as unset and 0. Rolls use `Math.random`, and the process takes a random function so tests control it.
- `volley`: brakes and stands still for 1.5 s, then fires three waves 0.5 s apart and returns to `chase` right after the third. A wave aims at the player's position at that moment and fires 13 Blades from -60° to +60° in 10° steps, 40 px from the Boss's centre at 500 px/s. Each wave of a volley uses a different one of the four naming rules (`dagger`, `knife`, `blade`, `shiv`, picked at random when the volley starts), numbered 1 to 13 in firing order.
- `retreat`: backs away from the player at 80 px/s for 1 s, then locks the direction to where the player is and enters `dash`.
- `dash`: accelerates (12000 px/s²) to 800 px/s along the locked direction and never turns. Touching the player (gap within 4 px) deals 999 and ends the dash at once, back to `chase`. A dash that has had 150 ms to get up to speed and then runs below half its speed was stopped by a wall or Obstacle, and goes to `recover`.
- `recover`: stunned (braking, no attack) for 1.5 s, then `chase`.

**Blades** (`kind: 'blade'`, `createBlades` in `roomWorldState.ts`): `bladeIdsFor(boss)` gives `13 × 3 = 39` pooled objects per Boss, ids `<boss>blade1..39`. They are role `object` with no `weaponId` (so `PickUpService` ignores them) and carry `{ class: 'weapon', impactDamageRate: 0.017 }`, a third of a dagger's 0.05, so a Blade at 500 px/s takes 8.5 Health. Pooled Blades are `destroyed` and not `alive`, so they are neither drawn, listed nor named; launching one revives it (`destroyed: false`, `alive: true`), renames it (`WorldObject.rename`), sets `vx/vy` to 500 px/s, `drag`/`friction` 0 and `max_velocity` 500 so it keeps that speed, and gives it a `thrown` whose target is a point far along the direction, so `MvDrive` and `PhysicsWorld` fly it like any Throw (it passes through Characters, a wall or Obstacle ends the Throw, and it leaves the room because Weapons ignore the bounds). `mvLimit` is 1: the Boss's launch costs nothing, the player's `acc` is its one throw. `BladeProcess` Destroys a Blade whose Throw has ended or that is 200 px outside the room, which returns it to the pool; with no free Blade a shot is skipped. A Blade carries `immuneId`: Impact Damage (`applyImpactDamage` in `ContactResolver.ts`) skips that Character. The Boss sets it to itself on launch and `acc` sets it to the player when it throws a Blade (any object with an `immuneId` field), so a returned Blade hurts the Boss but not the player. Blades are drawn with the dagger texture rotated to `angle`, and the Level Editor skips them. Several same-named objects need no special rule: a literal `<label1>` resolves to one of them, a Wildcard matches all (`acc dagger* warden`).

### Target Dummy and Room 2

**Target Dummy** (`kind: 'dummy'`, role `object`, prefab `dummy`, `roomPieces.targetDummy`, built by `createTargetDummy` in `roomWorldState.ts`): carries `{ class: 'target' }`, so nothing Collides with it (the player and the boulder walk and roll through it, a thrown dagger flies on through it) and walls do not stop it. It has no behavior rules, `health`/`maxHealth` (1000 from the prefab unless the room sets its own, e.g. wheel's 200; `CharacterState` shape, so `PhaserRoomView` draws its health bar and a `defeat` Exit requirement works unchanged) and the guard sprite (`KIND_TEXTURES.dummy`). Only a Weapon in flight hurts it, by Impact Damage with the Impact Cooldown above; the player's J attack does not. A defeated dummy is no longer drawn. It is not the tutorial1 `dummy`, a passive Guard that Collides; object ids stay unique, so wheel's is `dummy2` with the shown name `dummy`.

**Fetch and Pierce** (`content/fetchAndPierce.ts`, `FETCH_DEFINITION` and `PIERCE_DEFINITION` in `TUTORIAL_ROOMS` before `WHEEL_DEFINITION`, and in `ACTIVE_ROOM_IDS` after `tutorial2`) teach the two ideas wheel combines, one at a time. **fetch**: a wall (x 900–960, y 80–440) splits the room with a 260 px gap at the bottom; the boulder (`fetchboulder`, 1450, 560) is on the far side, low, and its plate (`fetchplate`, 300, 300) high on the near side, so `acc boulder plate` from the start hits the wall. Walking into the boulder does not move it. `acc boulder hacker` brings it to the player through the gap (it follows the player if they move, and stops at them without hurting them); from there `acc boulder plate` is a straight line. The Exit needs the plate pressed. Hint: `FETCH_HINT`. **pierce** (no hint): three Target Dummies named `dummy1`–`dummy3` (`PIERCE_DUMMIES`, x 820/1060/1300, `PIERCE_DUMMY_HEALTH` 30 each) stand in a row between the player (left) and a dagger (`piercedagger`, 1600). A thrown dagger flies through what it is not aimed at and hurts it on the way, so `acc dagger hacker` takes all three down and the player catches the dagger; aiming at `dummy1` (furthest from the dagger) also works, while aiming at `dummy3` spends the dagger on that one (R resets the room). The Exit needs all three defeated. `content/fetchAndPierce.test.ts` plays both.

**Wheel** (`content/wheel.ts`, `WHEEL_DEFINITION`, a `RoomDefinition` in `TUTORIAL_ROOMS`): a dagger (`wheeldagger`, lower left, like room) with unlimited `mvLimit` so it can be redirected through multiple `acc` Throws, and the Target Dummy (`dummy2`, 960, 390, in the middle so the player can circle it, `maxHealth` 200), no walls, `restoresHealth`, a no hint (pierce taught the idea) and the goal "Defeat the dummy, then walk into the exit." Its single Exit is a Locked Exit to `tutorial5` on the right wall (the default Exit position, drawn barred from the start), requiring `defeat dummy2`; it does not end the game. `createGameWorldState` builds wheel with the other tutorial and home area rooms and keeps only room from `createInitialWorldState`, so there is exactly one wheel. `roomRegistry` serves the same definition to the editors (`getRoomObjectConfigs`, `setRoomObjectConfigs`, `resetAllRooms`, `getRoomDefinition`).

### First Room Behavior

Room 1 initializes with Player Character (upper-left, named `hacker`), Dagger (lower-left), Boulder (environmental world object with role `object`), and Guards (hostile characters with role `enemy`, right). All World Object sprites and their names are shown by default. Exiting right leads to Room 2 (see Room 2 below):
- World objects display their name overhead above their sprite by default; the player character displays `hacker`. The player character's label (`hacker`) and all room objects are tab-completable in command line autocompletion.
- `acc <label1> <label2>` throws `<label1>` towards `<label2>` (an object or room exit) as a Throw (see Throw: it accelerates from rest under `mv_acceleration`, drag and `max_velocity`, ends at its first Collision, and a thrown Weapon hurts Characters it touches); an equipped weapon remains equipped until it exits pickup reach from its holder. If `<label2>` does not exist, `acc` rejects with `Cannot find "<label2>".`.
- `ls` and `mv` are hidden in the game interface. Their executors and `RoomDirectory` utilities are preserved in the codebase for tooling and debug; `mv` is rename-only.
- `acc <label1> $mouse` (Mouse Target, `isMouseTarget`, case-insensitive, only as `<label2>`): **hidden in-game** (`createRoomCommandSubmissionService` sets `allowMouseTarget: false` by default, so `$mouse` is omitted from `acc` usage, tab completion, Help lines, and in-game target resolution, rejecting with `Cannot find "$mouse".`). The underlying implementation (`isMouseTarget`, `MOUSE_TARGET`, `CommandContext.mouse`, and `allowMouseTarget: true` in `AccCommandExecutor` / `CommandSubmissionService`) is preserved in code: it wins over an object or exit with the same name, targets the context's mouse point at submission time (`targetObjectId` null, nothing discovered on arrival), rejects missing mouse points with `Move the mouse over the game first.`, sends Wildcard matches to the same point, reports `Threw <names> to $mouse.`, and uses `acc <label1> <label2|$mouse>` when enabled.
- `acc` never takes a Boss as its source (`canBeThrown` in `domain/Throwable.ts`; a Boss is the object with a `bossMode`). A named Boss source is rejected with `"<label1>" cannot be thrown.`; a Wildcard source skips it, and rejects with `Cannot find "<pattern>".` when only the Boss matches. A Boss can still be the target.
- `acc` Wildcard source: a `*` in `<label1>` (any run of characters, case-insensitive, any position, repeatable) is matched against the display names of every object in the current room (ignoring Discovery, player included). The typed command is not expanded; `<label2>` is always literal, so names may contain `*`. The target object is excluded from the matches (no same-object error); zero matches rejects with `Cannot find "<pattern>".`; existing targets are thrown and reported in one popup (`Threw a, b to target.`). Missing targets reject rather than renaming.
- The player walks with WASD (turning left or right horizontally when pressing A or D, flipping the sprite and equipped weapon offset in presentation), automatically picks up the Dagger (and any items) on contact/reach, and attacks with J. A melee attack hits the nearest Character whose box is within the held Weapon's `reach` (`domain/WeaponDefinition.ts`): unarmed 5 px, dagger 10 px for 35, spear 120 px for 20 (600 ms cooldown). The **spear** is a weapon-role object with `kind: 'spear'` (prefab `spear`, `roomPieces.spear`, sprite `items/weapons/spear-horizontal.png`, a longer thrust of 50 px over 260 ms); `weaponIdForKind` turns that kind into the holder's `weaponId`, and every other weapon object is a dagger. Its reach is longer than an 80 px crate, so a player standing behind a crate can stab the Character on the other side. Reach ignores what lies between, and thrown, a spear is an ordinary Weapon (one throw, Impact Damage by speed). Equipped weapons track the holder position in domain state (`dagger.x = holder.x, dagger.y = holder.y`, translating `dagger.x` forward during attack animation) while `PhaserRoomView` handles local coordinate attachment, mirroring, and attack translation animation. Holding Shift opens the inline command prompt under the player.
- Guard pursues player when player enters room's right half, walking around walls, boulders and crates (see Pursuit pathfinding), and gives up as soon as the player leaves that half; attacks within Reach.
- Player reaching 0 Health triggers `game-over`. Defeating guard stops pursuit. Walking into room's exit ends the game with `congratulations` in the room-only world (`createInitialWorldState`, used by editors and most tests); in the full game it leads to the arena, whose exit ends the game.
- The player's collider is 62×94, the visible part of the 125 px player sprite (its 32×32 image has 16×24 opaque pixels).

### Persistence

`WorldStateCodec` converts between `WorldState` and `WorldStateSnapshot`. `SaveSnapshot` (`schemaVersion` 4; a save from an older schema reads as no save) bundles domain state and raw command history into `LocalStorageSaveRepository`, which holds exactly one Save Slot (default key `hack-game.save`; Speed and AI editor sessions use `hack-game.editor-save` so they never touch the game's slot).

#### Save API (`GameSession`)

| Method | Behavior |
|---|---|
| `saveCurrentState()` | Writes the current world to the Save Slot, replacing any prior record. |
| `hasSavedState()` | `true` only if the slot holds a readable snapshot with the current `schemaVersion`; corrupt JSON counts as no save (never throws). |
| `loadSavedState()` | Hydrates the snapshot over the live `WorldState` in place and returns `true`; returns `false` and changes nothing if there is no usable save. Restores positions, health, equipment, process instances, `simulationTick` and `commandHistory`; forces `outcome = 'playing'`, releases held keys and enters Movement Mode (unsent command drafts are dropped by the scene).|

**Save Point: entering a room.** `GameScene.update` watches `currentRoomId`; when it changes while the outcome is `playing` (walking through an Exit), it calls `session.saveCurrentState()`, so the record holds the player at the new room's entry. A fresh run or `RESTART` immediately writes the initial Room 1 state to the Save Slot, replacing the previous record. Resume mode loads that record when valid; if hydration fails it falls back to a fresh run. A fresh page load may begin from the title and offer `[RESUME]` when the existing slot is valid.

### Room Reset (R)

`GameScene.handleKeyDown` handles `R` in Movement Mode only (Command Mode types it, the Pause overlay and Game Over menu never reach it, a held key is ignored) and only while `outcome === 'playing'` and the Command Editor is closed. `resetRoom()` calls `GameSession.loadSavedState()`, which restores the Save Slot's record in place (objects, Health, `simulationTick` and Impact cooldowns; in-flight Throws, Arrows, `acc` and any Command Mode draft are dropped; Movement Mode resumes) and never writes the slot. The scene then clears held-slot and draft state, re-mounts `PhaserRoomView` and recreates `PhaserGameHud` so the room hint and tutorial prompts play again. Recorded Commands and command history live outside the world and are kept. With no usable record (the start room before the first Save Point), it calls `scene.restart({ resumeFromSave: false })` like `RESTART`. Help lists `R` under `-- SHORTCUTS --`.

### Game Over Choices

When `outcome === 'game-over'` and the Player Character is defeated (`alive === false`), `CombatFeedback` and `PhaserRoomView` first play the pre-menu death sequence before `PhaserGameOutcomePanel` opens:
- **Knockback (`DAMAGE_KNOCKBACK_DURATION_MS`, 150 ms)**: The player sprite knocks back away from `(lastDamageFromX, lastDamageFromY)` along `knockbackDirection` (`ShapeCollisionWorld.resolveMovement` against room bounds, walls, and obstacles), keeping `player-idle` visible with red damage tint and blood burst particles while hiding the `hacker` label and any equipped weapon.
- **Dead pose (`PLAYER_DEATH_HOLD_MS`, 850 ms; `PLAYER_DEATH_DURATION_MS`, 1000 ms total)**: After knockback completes, the player sprite switches to `'player-dead'` (`src/assets/game/characters/player/dead.png`) on the floor and holds before `isGameOverReady` opens the Game Over panel (keeping `'player-dead'` visible behind it).
- **Input blocking**: While `outcome !== 'playing'` during the death sequence, `GameScene.handleKeyDown` swallows gameplay, pause (`Space`/`P`), and command keys; if the player dies while in Command Mode the scene returns to Movement Mode and clears the draft.

Once ready, `PhaserGameOutcomePanel` shows the `[RESET]` and `[TITLE]` choices below the message in the terminal-style Pause Menu theme. Selection state lives in `GameOverMenu` (Phaser-free, unit-tested).

- **Keyboard**: Left/Right, Up/Down, or WASD moves the selection with wrap-around, and Enter confirms. `[RESET]` reloads the Save Slot state at the room entry point with `resumeFromSave: true`; `[TITLE]` starts the Title Scene directly while leaving the Save Slot untouched. While the menu is active `GameScene.handleKeyDown` swallows all other keys, so letters cannot enter Command Mode; if the player dies while in Command Mode the scene returns to Movement Mode and clears the draft.
- **Mouse**: hovering selects an option, clicking confirms it.
- **Default selection**: `[RESET]`.
- **Effect**: `[RESET]` restarts the scene with `resumeFromSave: true` and falls back to a fresh room start when no usable save exists. `[TITLE]` starts `TitleScene` directly and leaves the Save Slot untouched.

### Enemy Death Feedback

When a hostile enemy (`guard`, `archer`, `boss`) or Target Dummy (`dummy`) transitions from `alive: true` to `alive: false` in the current room, `CombatFeedback` and `PhaserRoomView` play a game-time-synchronized death sequence (centralized in `presentation/deathFeedbackConstants.ts`, reusing `ShapeCollisionWorld`-resolved knockback via `stepDeathKnockback`):
- **Knockback & Flash**: The defeated entity stays visible while knocking back away from `(lastDamageFromX, lastDamageFromY)` (with `lastDamageDirX`/`lastDamageDirY` fallback recorded in `Damage.ts`), flashing `DAMAGE_TINT` and flickering (suppressed in Command Mode) while hiding its overhead name tag immediately.
- **Boss Overload Sequence (`kind: 'boss'`)**: After knockback, the Boss shudders in place with alternating white-hot/red overload flash and staggered blood bursts before shattering.
- **Particle Shatter & World-Camera Micro-Shake**: Once knockback/shudder completes, the sprite hides and breaks into pixel-snapped `DeathParticle` shards rendered on `combatParticles` (`ENEMY_DEATH_PARTICLE_CONFIG.particleSize` and `bossSizeMultiplier` are directly adjustable). Kills queue `CameraShakeRequest`s triggered on `cameras.main` only (`DEATH_CAMERA_SHAKE_CONFIG`), keeping `uiCamera` HUD and command overlays unshaken. Observing an already-dead enemy in a loaded save never replays death effects.

## Class Relationships

```mermaid
classDiagram
  PhaserScene <|-- TitleScene
  PhaserScene <|-- GameScene
  PhaserScene <|-- LevelEditorScene
  PhaserScene <|-- SpeedEditorScene
  PhaserScene <|-- BehaviorTreeEditorScene

  GameScene --> GameSession
  GameScene --> InlineCommandInputView
  GameScene --> FeedbackView
  GameScene --> PhaserRoomView
  GameScene --> WorldObjectViewRegistry

  GameSession --> WorldState
  GameSession --> CommandSubmissionService
  GameSession --> SimulationClock
  GameSession --> SimulationEngine
  GameSession --> SaveRepository

  WorldState *-- Room
  Room *-- Exit
  WorldState *-- WorldObject
  WorldState *-- ProcessInstance
  WorldObject --> BehaviorRule
  BehaviorRule --> ProcessDefinition
  WorldObject "1" <-- "0..*" ProcessInstance : ownerObjectId
  ProcessInstance --> ProcessDefinition : definitionId

  CommandSubmissionService --> CommandParser
  CommandSubmissionService --> CommandRegistry
  CommandSubmissionService --> CommandRequirementChecker
  RegisteredCommand --> CommandExecutor
  SimulationEngine --> WorldObjectProcess
  TickSimulationEngine --> PhysicsWorld : steps every body
  TickSimulationEngine --> MvDrive : applies acc pull
  TickSimulationEngine --> ContactResolver : triggers
  MvDrive ..> PhysicsWorld : ends a Throw on onCollision

  LevelEditorScene ..> room : reads & overwrites ROOM_OBJECTS
  LevelEditorScene --> EditorHistory : manages undo stack
  LevelEditorScene --> PrefabModeController : manages in-level prefab mode
  PrefabModeController ..> prefabRegistry : reads & updates PrefabDefinition
  prefabRegistry ..> roomRegistry : propagates template changes across rooms
  LevelEditorScene ..> roomSerializer : serializes RoomObjectConfig[]
  SceneManager ..> GameScene : manages transitions & hotkeys
  SceneManager ..> CommandEditorOverlay : manages F1 toggle
  SceneManager ..> LevelEditorScene : manages transitions (F2 toggle)
  SceneManager ..> SpeedEditorScene : manages transitions (F3 toggle)
  SceneManager ..> BehaviorTreeEditorScene : manages transitions (F4 toggle)
  CommandEditorOverlay ..> GameScene : overlays gameplay level & reuses live simulation
  SpeedEditorScene ..> room : reads & overwrites ROOM_OBJECTS
  SpeedEditorScene ..> speedEditorSession : wraps GameSession & TickSimulationEngine
  speedEditorSession --> PlayerMovementProcess : reuses main movement physics
  BehaviorTreeEditorScene ..> aiEditorSession : wraps GameSession & TickSimulationEngine
  aiEditorSession --> BehaviorTreeProcess : runs behavior tree per tick
  BehaviorTreeProcess --> BehaviorTreeEvaluator : evaluates tree hierarchy
  roomWorldState ..> room : constructs WorldState from ROOM_OBJECTS
```

## Source Layout

```text
src/
  main.ts, createGame.ts
  application/  GameSession.ts, InputModeController.ts, editorStorage.ts
  ai/           behaviorTree/{BehaviorTreeTypes.ts, BehaviorTreeEvaluator.ts, BehaviorTreePresets.ts, BehaviorTreeProcess.ts, BehaviorTreeModel.ts}
  content/      room.ts, wheel.ts, arena.ts, bossConstants.ts, enemyAttackConstants.ts, roomConstants.ts, weaponConstants.ts, archerConstants.ts, roomCommands.ts, roomSerializer.ts, roomWorldState.ts, createRoomSession.ts, roomPieces.ts, tutorialRooms.ts, homeArea.ts, prefabRegistry.ts
  scenes/       TitleScene.ts, GameScene.ts, SceneManager.ts, CommandEditorOverlay.ts, LevelEditorScene.ts, levelEditorHistory.ts, SpeedEditorScene.ts, speedEditorSession.ts, BehaviorTreeEditorScene.ts, aiEditorSession.ts, editorTheme.ts, prefabModeController.ts
  domain/       WorldState.ts, ObjectKind.ts, Room.ts, WorldObject.ts, BasicWorldObject.ts, CharacterState.ts, CollisionWorld.ts, CollisionResponse.ts, PathFinding.ts, ColliderTag.ts, PhysicsAttr.ts, PlayerDefeat.ts, RoomTravel.ts, MvLimit.ts, PressurePlate.ts, CombatService.ts, PickUpService.ts, WeaponDefinition.ts, ids.ts, JsonValue.ts, WorldPath.ts, WorldPathResolver.ts, VirtualWorldPathResolver.ts, Prefab.ts
  processes/    BehaviorRule.ts, ProcessDefinition.ts, ProcessInstance.ts
  commands/     mvConstants.ts, mvSerializer.ts, CommandSubmissionService.ts, CommandRegistry.ts, RegisteredCommandRegistry.ts, CommandParser.ts, VirtualCommandParser.ts, CommandRequirement.ts, CommandRequirementChecker.ts, EveryCommandRequirementChecker.ts, ParsedCommand.ts, CommandHistory.ts, CommandLog.ts, CommandFeedback.ts, CommandResult.ts, executors/{base.ts, acc.ts, ls.ts, mv.ts, commandHelpers.ts}
  simulation/   SimulationClock.ts, SimulationEngine.ts, RealtimeSimulationClock.ts, TickSimulationEngine.ts, tickConstants.ts, PhysicsWorld.ts, Drive.ts, Pursuit.ts, MvDrive.ts, physicsConstants.ts, physicsSerializer.ts, ContactResolver.ts, room/{RoomProcesses.ts, RangedProcesses.ts, BossProcesses.ts, MeleePreAttack.ts}
  persistence/  SaveSnapshot.ts, SaveRepository.ts, LocalStorageSaveRepository.ts, WorldStateCodec.ts, JsonWorldStateCodec.ts
  presentation/ GameOverMenu.ts, PhaserCommandLogView.ts, commandLogLayout.ts, PhaserErrorFloatView.ts, worldViewLayout.ts, InlineCommandInputView.ts, FeedbackView.ts, PhaserFeedbackView.ts, PhaserRoomView.ts, CombatFeedback.ts, deathFeedbackConstants.ts, PhaserGameOutcomePanel.ts, PhaserGameHud.ts, MacroIndicatorView.ts, uiTheme.ts, uiTransitions.ts, InputBindings.ts, WorldObjectViewRegistry.ts
assets/         fonts/, ui/, characters/{player, guard, archer}/, items/{weapons/, arrow.png}, objects/{boulder, crate, plate, plate-pressed}.png
docs/           architecture.md, adr/0001..0016
```

### Character Animations & Spritesheets

- **Player Dead Sprite (`src/assets/game/characters/player/dead.png`)**:
  - 32×32 RGBA pixel-art sprite matching `idle-retro.png`, depicting the defeated player lying flat on the ground (`PLAYER_DEAD_TEXTURE_KEY = 'player-dead'` in `WORLD_OBJECT_TEXTURE_URLS`).

- **Enemy Pre-Attack Sprites (`characters/guard/pre-attack.png`, `characters/archer/pre-attack.png`)**:
  - 32×32 RGBA pixel-art sprites matching `guard/idle-retro.png` and `archer/idle.png` (`'guard-pre-attack'` shared by Guard and red-tinted Boss; `'archer-pre-attack'` for Archer), rendered by `PhaserRoomView` while `preAttacking === true`.

- **Guard Swing Animation (`src/assets/game/characters/guard/swing.png`)**:
  - Horizontal spritesheet strip for Phaser (`frameWidth: 1254, frameHeight: 1254`, 5 frames, 6270×1254).
  - Frame breakdown:
    - Frame 0: Neutral ready stance, perfectly aligned with `idle.png`.
    - Frame 1: Windup anticipation with elbow lifted and club cocked back overhead.
    - Frame 2: Forward slash impact with dynamic white crescent motion arc.
    - Frame 3: Follow-through extension angling down-forward.
    - Frame 4: Recovery arc pulling the club smoothly back into ready stance.
  - Usable in Phaser via `scene.load.spritesheet('guard-swing', guardSwingUrl, { frameWidth: 1254, frameHeight: 1254 })`.

## Level Editor

`LevelEditorScene` (`'level-editor'`) provides visual editing of world object positions, sizes, character stats, weapon parameters, and collision shapes across all rooms in the game. Accessible from anywhere via **F2**; pressing **F2** returns to the current active playable scene (`'game'`). When opened via **F2** during gameplay, `SceneManager` reads the player's current room ID from `getWorldState().currentRoomId` and starts the editor focused on that room. When exiting the editor (via **F2**, top-right key hint, or the `PLAY <ROOM> (F2)` button), `SceneManager.exitEditor()` passes `{ startingRoomId }` to `GameScene`, seamlessly launching gameplay right from the currently edited room.

The editor supports all tutorial rooms (`tutorial1` to `tutorial5`), home area rooms (`storage`, `yard`, `lane`, `gate`), `wheel`, `room` and `arena` through a unified room registry (`src/game/content/roomRegistry.ts`). wheel is defined in `content/wheel.ts` and listed in `TUTORIAL_ROOMS`, but plays between `gate` and `room`: the order is `ACTIVE_ROOM_IDS` in `roomSequence.ts`, whose chaining (`rechainActiveRoomExits`) `getActiveRoomDefinitions` applies before the game is built, and the source Exits are kept in the same order; in the editor its Exit draws like any other. Only `room` is saved to source (`/api/save-room`); an edit to any other room, `arena` included, lives in memory (`setRoomObjectConfigs`) until the page is reloaded or `resetAllRooms` runs. The editor keeps the Boss's `kind`, health and Strike Damage through that round trip and never draws its Blades; it has no button to spawn a Boss.

Editable configurations in `room` export directly to `room.ts` (`ROOM_OBJECTS`) via `/api/save-room`. Other rooms sync live to in-memory room configurations (`TUTORIAL_ROOMS`, `HOME_AREA_ROOMS`), allowing seamless editing and testing. Objects use base sizes (`CHARACTER_BASE_SIZE` 176×176, `DAGGER_SIZE` 72×72) with default 1.00 scales. Editor controls dock below room view (`y = 720..1010`), leaving room area (`y = 80..700`) unobstructed. Editor navigation and hotkeys are managed centrally by `SceneManager`.

### Room Selection & Geometry

- **Room Selection Bar**: Positioned at Row 2 (`y = 44`). It is owned by `LevelEditorRoomBar` and shows the active room pills, `◄` / `►` navigation, insert/remove actions, unused-room pills, and the Prefabs entry point.
- **Active and Unused Pools**: `roomRegistry` maintains `activeRoomIds` and `unusedRoomIds`. Removing a room moves it to the unused pool rather than deleting it; unused rooms remain selectable and editable.
- **Insert Actions**: An unused room can be inserted after any active room. The insert modal also creates a custom empty room with a standard player-free blank layout and inserts it into the active sequence.
- **Insert Position & Room Rename**: Choosing `+ INSERT TO GAME`, an unused room in the insert modal, or `+ NEW EMPTY LEVEL` opens the after-level picker (`openPositionModal`), which includes a `NAME` readout and `[RENAME]` button (`window.prompt`) to rename the room ID before inserting. Names are trimmed and validated to be non-empty, lowercase (`hasUppercase` from `domain/label.ts`), whitespace-free, not `'end'`, and unique across active and unused rooms. The selected room is inserted immediately behind the chosen active room (reusing the renamed ID across room pills, HUD header, exit labels, and `roomSequence.ts`).
- **Sequence Persistence**: `SAVE SEQUENCE` writes active and unused room IDs plus the complete room content snapshot to `roomSequence.ts` through `/api/save-room-sequence`. Reloading the app restores sequence membership and room layouts, goals, hints, walls, exits, and custom rooms.
- **Exit Re-Chaining**: Every active room exit is re-linked after removal or insertion. Each active room points to the next active room; the final active room points to `ROOM_IDS.end` with `endsGame: true`. Exit requirements are preserved.
- **Navigation**: PageUp/PageDown and the room arrows cycle only within the pool containing the current room. A removed room switches to an adjacent active room, and reset restores the initial 11-room active pool.
- **Standalone Play**: F2 play mode includes the edited active sequence and can also build a standalone unused room when used for focused testing.
- **Room Cycling Hotkeys**: `PageUp` navigates to the previous room; `PageDown` navigates to the next room (with wrap-around).
- **Auto-Sync on Transition**: Switching rooms automatically syncs the current room's objects to memory before loading the next room's layout.
- **Play from Current Level**: Exiting the level editor starts `GameScene` directly at the room currently open in the editor (`startingRoomId`). `createGameWorldState` positions the player in that room, establishes a save point on entry, and configures the room's specific goals, hints, obstacles, and door lock states.
- **Dynamic Room Geometry**:
  - Immovable solid walls (`def.walls`) are drawn with stone texture and mortar lines for rooms with walls (`tutorial4`, `storage`, `yard`, `lane`, `gate`).
  - Room dividers are conditionally rendered only for rooms with dividers (`room` and `tutorial3`).
  - Exit door label and goal text update dynamically to match the active room's exit destination and objective.

### Features & Controls

| Action | Control |
|---|---|
| **Room Navigation** | Room pills at `y = 44`, `◄` / `►` buttons, or `PageUp` / `PageDown` hotkeys |
| **Reposition** | Drag sprite, or arrow keys (1 px, Shift: 10 px; blocked from collisionbox overlap) |
| **Uniform Scale** | Drag yellow corner handle, `+`/`-` keys, or panel `×1.1` / `÷1.1` buttons (blocked from collisionbox overlap) |
| **Spawn / Despawn** | `+ GUARD`, `+ DAGGER`, `+ CRATE`, `+ BOULDER`, `+ DUMMY` buttons (`+ DUMMY` spawns a Target Dummy `targetdummy`, `targetdummy2`…, named `dummy`, 1000 Health; it and pressure plates are never in the way of overlap checks, `passesThrough` in `levelEditorHistory.ts`; spawns in non-overlapping spot using `<name><num>` naming for multi-instances such as `guard_b`, `guard_c`, `dagger2`, `crate2`); despawn with `REMOVE SELECTED` or `Del`/`Backspace` |
| **Collisionboxes** | Non-weapon objects render green collider outlines: rectangles (`110×scaleX` by `160×scaleY` for characters, or custom `colliderWidth`×`colliderHeight`), or circles of diameter `colliderWidth` for `colliderShape: 'circle'` (the boulder); weapons have no collisionbox; pressure plates (`kind: 'plate'`) allow overlap |
| **Collider Box Editing** | Drag green corner handle, hotkeys `[` / `]`, panel `BOX +` / `BOX -` buttons, or inspector `box_w` / `box_h` fields (+/- 10, Shift: 50, click for prompt; blocked from collisionbox overlap). For a circle, either field sets the diameter |
| **Selection** | Click sprite, panel list entry, or cycle with `Tab` / `Shift+Tab` |
| **Character Stats** | Edit guard `max_health`, `speed` & `strike_dmg`, or player `max_health` (`+/-` 10, Shift: 50, click value for prompt) |
| **Weapon Stats** | Edit weapon `attack_dist`, `attack_dur`, `hold_offset_x`, `hold_offset_y` (`+/-` 10, Shift: 50, click value for prompt) |
| **Physics** | Per-object `drag`, `friction`, `mass`, `max_velocity`, `restitution` values (`+/-`, click value for prompt, `R` resets one to the default; unset values show the global default dimmed). Written to `room.ts` as top-level fields, only for the fields set |
| **Test Equip** | `TEST EQUIP` / `TEST UNEQUIP` button toggles preview attachment to player at hold offsets, moving with player |
| **Test Attack** | `TEST ATTACK` button (or `J` with weapon selected) runs attack translation animation ($d(t) = \text{round}(\sin(t \cdot \pi) \cdot \text{dist})$) |
| **Command Editor Access** | **F1** shortcut |
| **Speed Editor Access** | `OPEN SPEED EDITOR (F3)` button or **F3** shortcut |
| **AI Editor Access** | `AI EDITOR (F4)` button or **F4** shortcut |
| **Return to Game** | **F2**, top hint, or `PLAY <ROOM> (F2)` button (plays game directly from currently selected room) |
| **Undo / Redo** | `Ctrl+Z` reverses operations via invertible delta stack (move, scale, collider box, character/weapon stats, physics values, spawn/despawn) |
| **Toggle Panel** | **P** toggles bottom property panel visibility |
| **Save** | `SAVE TO ROOM.TS` (for `room`) overwrites file via `/api/save-room` and syncs in-memory `ROOM_OBJECTS` and `GAME_WEAPON_CONFIG`; for other rooms, `SAVE <ROOM>` syncs to in-memory definitions with confirmation toast |

### Generated source files

The editors save by overwriting whole files from a template: `room.ts` (`roomSerializer.ts`), `Prefab.ts` (`prefabSerializer.ts`), `physicsConstants.ts` (`physicsSerializer.ts`), `mvConstants.ts` (`mvSerializer.ts`) and `commandModeConstants.ts` (`commandModeSerializer.ts`). Whatever else such a file exports is lost on the next save and breaks every importer, so shared names live in files that are not generated: `simulation/tickConstants.ts` (`SIMULATION_TICK_MS`, re-exported by `TickSimulationEngine`) and `domain/ObjectKind.ts` (`ObjectKind`, which `room.ts` repeats as a literal union in its own generated interface). `content/generatedSources.test.ts` fails when any module imports a name from one of the five files that its template does not write, and when the two kind unions differ. A new export for a generated file has to be added to its serializer's template too.

### Weapon Configuration Subsystem

All weapon constants, animation translation curves, and runtime configurations are centralized in `src/game/content/weaponConstants.ts`:
- **Dimensions & Offsets**: `DAGGER_SIZE` (72×72), `DEFAULT_WEAPON_HOLD_OFFSET` (`{ x: 20, y: 26 }`, mirrored horizontally based on character facing).
- **Attack Animation Parameters**: `DEFAULT_DAGGER_ATTACK_DISTANCE` (30 px); dagger `attackDurationMs` is the sum of its configured Startup, hold, and Recover times.
- **Weapon Startup, Hold, and Recovery**: `WEAPON_ATTACK_VISUAL_CONFIG` in `weaponConstants.ts` exposes editable millisecond timings. Dagger and spear positions ease to full reach during Startup, stay extended during hold, then ease back during Recover; each attack duration is the sum of its phases.
- **Runtime Mutability & Serialization**: Shared `GAME_WEAPON_CONFIG` allows live updates from `LevelEditorScene` and undo/redo stacks. Object configs in `ROOM_OBJECTS` (`src/game/content/room.ts`) optionally persist custom `attackDistance`, `attackDurationMs`, `holdOffsetX`, and `holdOffsetY` per weapon instance, formatted and exported via `roomSerializer.ts`. Backwards compatibility is preserved through re-exports in `roomConstants.ts`.

## Command Editor

`CommandEditorOverlay` provides live in-game command tuning overlaying the gameplay level (`GameScene`). Accessible from anywhere via **F1**; pressing **F1** or the `CLOSE (F1)` button closes the overlay.

The Command Editor directly overlays the active gameplay level and reuses its live simulation, room view, world state, and command terminal without creating an isolated mock session.

### Parameters (MV & Physics Defaults)

| Parameter | Default | Unit | Description |
|---|:---:|:---:|---|
| `mv_acceleration` | 5000 | px/s² | Pull toward target (global; Force is mass × this, so mass does not change it) |
| `drag` | 0.5 | 1/s | Default air loss of speed per second for objects without their own value |
| `friction` | 1 | 1/s | Default ground loss of speed per second; not applied while Thrown |
| `mass` | 1 | - | Default mass (minimum 0.001) |
| `max_velocity` | 1000 | px/s | Default speed cap on force-added velocity |
| `restitution` | 0.5 | - | Default bounce; a Collision uses the product of both objects' values |
| `min_velocity` | 5 | px/s | Below this, an unpushed body rests |
| `min_collide_move_velocity` | 50 | px/s | A resting body gaining less in a Collision stays put |
| `commandTimeScale` | 0.25 | × | Simulation time scale during Command Mode (range 0.01 – 2.0; 25% speed by default) |

### Features & Runtime Behavior

- **Gameplay Level Overlay**: Mounts directly on `GameScene` at `y = 670..1040` (depth 100), keeping the active room chamber visible above so players can observe Throws in real time.
- **Direct Code & Session Reuse**: Calls `session.submitCommand` directly on the active room's `GameSession`, updating the live world state and streaming feedback into `PhaserCommandInputView`.
- **Command Mode Slow Down Speed Section**: Column 2 provides a dedicated tuning section for `commandTimeScale` (default `0.25`, range `[0.01, 2.0]`). Features incremental step buttons (`-0.10`, `-0.05`, `+0.05`, `+0.10`, Shift: 5x multiplier) and click-to-prompt direct numeric entry. Dynamically synchronizes `InputModeController`, `GameSession`, and `SimulationClock`, updating HUD mode status (`CASTING / ×<scale>`), terminal heading (`COMMAND / TIME ×<scale>`), and ratio indicator (`Moving: ×1.00 · Command: ×<scale> (<percent>%)`).
- **Live MV Telemetry**: Tracks active thrown entity state (object ID, real-time speed in `px/s`, velocity vectors, target) directly from the room's live simulation ticks as commands are entered in the terminal.
- **Step & Direct Input**: `+` / `−` step buttons (Shift for 5x multiplier) or click parameter values for prompt number input. Clamped to safe thresholds.
- **Save Changes**: `SAVE CHANGES` button writes `mv_acceleration` to `src/game/commands/mvConstants.ts` via `/api/save-mv`, global physics defaults to `src/game/simulation/physicsConstants.ts` via `/api/save-physics`, and Command Mode Slow Down Speed to `src/game/commands/commandModeConstants.ts` via `/api/save-command-mode` (alongside `localStorage` caching), immediately syncing runtime `GAME_MV_CONFIG`, `GAME_PHYSICS_CONFIG`, and `GAME_COMMAND_MODE_CONFIG`.
- **Reset Defaults**: Restores default values for `mv_acceleration`, the seven global physics parameters, and `commandTimeScale` (`0.25`).
- **Navigation & Hotkeys**: **F1** toggles the Command Editor from `GameScene` or returns to the active game scene with the overlay open from any other editor; **F1** or `CLOSE (F1)` closes the overlay.

## Speed Editor

`SpeedEditorScene` (`'speed-editor'`) tunes player movement speed in real time. (MV throw physics tuning has moved to the **Command Editor** accessible via **F1**). It reuses main game movement simulation (`GameSession`, `InputModeController`, `TickSimulationEngine`, `PlayerMovementProcess`).

### Physics Parameters

#### Player Movement Physics

| Parameter | Default | Unit | Description |
|---|:---:|:---:|---|
| `maxSpeed` | 300 | px/s | Velocity cap in movement mode |
| `acceleration` | 2500 | px/s² | Speed-up rate toward input direction |
| `frictionAcceleration` | 3000 | px/s² | Braking deceleration when movement input stops |
| `turnaroundAcceleration` | 1600 | px/s² | Snappy reversal acceleration opposing velocity |
| `movementMode` | `'acceleration'` | mode | `'acceleration'` (accel/friction/turnaround) or `'constant'` (instant constant `maxSpeed` when pressed, instant stop on release) |

### Features & Runtime Behavior

- **Live Tuning While Moving**: Keyboard movement (Arrows) runs continuously during mouse interaction, giving immediate tactile feedback on physics changes.
- **Step & Direct Input**: Parameter buttons (`+` / `−` with step sizes, Shift: 5x multiplier) or click value for exact number prompt. Clamped to minimum safe values.
- **Movement Mode Toggle**: Toggles `movementMode` between `[ ACCEL / FRICTION ]` and `[ CONSTANT (INSTANT STOP) ]` in Column 1, immediately updating live simulation and saving with `SAVE CHANGES` to `src/game/content/room.ts`.
- **Live Telemetry & Speedometer**: Displays real-time player speed (`px/s`), velocity vectors (`vx`, `vy`), input direction (`moveX`, `moveY`), and dynamic visual speedometer gauge bar.
- **Reset Position**: **R** (or `RESET POSITIONS (R)` button) snaps player and dagger back to start coordinates with zero velocity for clean trials.
- **Reset Defaults**: Restores default player movement physics values.
- **Save Changes**: `SAVE CHANGES` button writes updated player speed to both `src/game/content/room.ts` (`/api/save-room`) and `src/game/content/roomSequence.ts` (`/api/save-room-sequence`) so `ROOM_CONTENT_SNAPSHOT` hydration preserves the saved speed on reload.
- **Navigation**: Accessible from anywhere via **F3**; **F3** exits to the current active playable scene (`'game'`), **F1** opens Command Editor, **F2** opens Level Editor, **F4** opens AI Editor.

## Behavior Tree & AI System

The Behavior Tree subsystem provides hierarchical AI decision-making for guards and bosses, executing inside `TickSimulationEngine` through `BehaviorTreeProcess`.

### Node Taxonomy

| Category | Node Types | Purpose |
|---|---|---|
| **Composite** | `selector`, `sequence` | Control flow branch evaluation (`selector` falls back until success, `sequence` steps until failure) |
| **Decorator** | `cooldown`, `inverter` | Modifies or rate-limits child execution (e.g. boss charge attack every 3.5s) |
| **Condition** | `is_player_in_range`, `is_player_in_zone`, `is_health_below` | Queries world state, distance, or health ratios |
| **Action** | `chase_player`, `melee_attack`, `charge_attack`, `patrol`, `flee`, `wait`, `heal` | Mutates entity position, attacks target, activates boss abilities, or patrols |

### Node Statuses & Telemetry

Each node evaluates to one of three statuses per simulation tick:
- `SUCCESS`: Node completed its objective (e.g. strike hit, reached target range, condition true). Glows green (`#00e676`).
- `FAILURE`: Node failed or condition false (e.g. out of reach, on cooldown). Outlines red (`#ff1744`).
- `RUNNING`: Node is performing an ongoing action (e.g. chasing, dashing, waiting). Glows yellow (`#ffea00`).

### Presets

1. **Standard Guard AI** (`standard-guard`): Classic room guard that triggers when the player enters the right half of the room, pursuing and attacking.
2. **Patrol & Ambush Guard** (`patrol-guard`): Loops between waypoints until the player enters detection radius, then intercepts.
3. **Boss: Cyber Enforcer (2-Phase)** (`boss-cyber-enforcer`): Multi-phase boss with Phase 1 stalker tactics, transitioning at `<50% HP` into Phase 2 Berserk with high-speed charge dashes and 1.4x pursuit speed.
4. **Hit & Run Skirmisher** (`hit-and-run`): High-mobility skirmisher that approaches, strikes, retreats to safe distance to reset, and flees when low on health.
5. **Tank Boss** (`tank-boss`): Heavy armored boss with area patrol, high-damage melee smash, and active chassis repair when the player retreats.

## AI Behavior Tree Editor

`BehaviorTreeEditorScene` (`'behavior-tree-editor'`) provides an interactive visual editor and live simulation sandbox for boss and enemy behavior trees. Accessible from anywhere via **F4** (or the **AI EDITOR (F4)** button in the Character Stats panel).

### Editor Layout & Capabilities

1. **Upper Live Room Chamber (`y = 80..700`)**:
   - Reuses Room 1 layout and `PhaserRoomView` directly, running domain physics and combat in real-time inside `GameSession`.
   - Control player with Arrow keys. Click any enemy in the room (`guard`, `guard_b`, `guard_c`) to preview the AI Behavior Tree with that clicked enemy.
   - Live visual detection radius (cyan ring, 380px), attack reach (red ring, 60px), and active target ring rendered around the selected enemy in room coordinates.
   - Overhead action tags (`[GUARD] [CHASING]`, `[ALERTED]`, etc.) floating above the previewed enemy entity.
   - All standard Room 1 entities and obstacles rendered with full interpolation.

2. **Top Navigation & Simulation Toolbar (`y = 14..62`)**:
   - Organized in a dual-row header preventing UI overlaps:
     - Row 1 (`y = 14`): Scene title and clean navigation hotkey hints (**R** for reset, **P** for panel toggle, **F1** for Command Editor, **F2** for Level Editor, **F3** for Speed Editor, **F4** for Game).
     - Row 2 (`y = 48`): Preset selector buttons (`STD GUARD`, `PATROL GUARD`, `CYBER BOSS`, `HIT & RUN`, `TANK BOSS`) with active selection highlights on the left; playback controls on the right (`PAUSE (SPC)` / `RESUME (SPC)`, `STEP (T)`, `RESET (R)`).

3. **Bottom Dock Panel (`y = 720..1015`, toggleable with P key)**:
   - **Column 1: Behavior Tree Graph Canvas**: Dynamic 2D tree layout with parent-child connection lines, execution halo glow reflecting `SUCCESS`, `FAILURE`, and `RUNNING` statuses each tick, interactive panning via drag, and `[CENTER]` button.
   - **Column 2: Tree Editing**: Palette of child node insertion buttons color-coded by category (Purple for Composites, Orange for Decorators, Blue for Conditions, Green for Actions), sibling reordering with `◄ MOVE NODE` and `MOVE NODE ►`, and `DELETE (DEL)` button (root protected).
   - **Column 3: Node Inspector & Telemetry & Actions**: Real-time telemetry (Boss HP, Phase 1 vs Phase 2, distance to player), interactive phase testing buttons (`DMG BOSS (-25)` / `HEAL BOSS (+25)`), parameter tuning buttons for selected node, `SAVE TO GAME` (writes tree into `room.ts`), and `COPY JSON`.

### Controls & Shortcuts

| Action | Control |
|---|---|
| **Open AI Editor** | **F4** (from anywhere) or **AI EDITOR (F4)** button in Level Editor |
| **Open Command Editor** | **F1** |
| **Open Level Editor** | **F2** |
| **Open Speed Editor** | **F3** |
| **Move Player in Room** | **Arrow keys** |
| **Preview AI with Enemy** | Click enemy in room chamber |
| **Toggle Bottom Panel** | **P** key |
| **Play / Pause Sim** | **Space** or `PAUSE (SPC)` button |
| **Step Sim (+33ms)** | **T** or `STEP (T)` button |
| **Reset Positions** | **R** or `RESET (R)` button |
| **Pan Tree Canvas** | Drag mouse inside Behavior Tree Graph area |
| **Center Tree Canvas** | Click `[CENTER]` button |
| **Select Node** | Click node card in graph |
| **Delete Node** | `Delete` / `Backspace` or `DELETE (DEL)` button |
| **Damage Boss (-25 HP)** | `DMG BOSS (-25)` button |
| **Heal Boss (+25 HP)** | `HEAL BOSS (+25)` button |
| **Return to Game** | **F4** |

## Framework References

- [Phaser Scene API](https://docs.phaser.io/api-documentation/4.0.0/class/scene) — scene lifecycle.
- [MDN: localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) — browser persistence.

### Room Background Presentation

`drawRoomBackdrop` draws a deterministic colored pixel-style stone floor, raised north-wall masonry, wall contact shadows, moss/chips, and warm pixel sconces through Phaser Graphics. `PhaserRoomView` shares this decoration across the game and editor previews. The exit uses a teal frame and directional arrow. The former debug midpoint divider is removed visually; guard activation still uses the domain right-half threshold. All decoration stays presentation-only with no new collision bodies or world objects, and uses the existing room bounds. Background graphics are created on mount and destroyed with the room view.

### Colored Character Assets

Player and guard idle textures load from `characters/player/idle-color.png` and `characters/guard/idle-color.png`. They are transparent colored pixel-style character illustrations generated with built-in ImageGen: a teal-hooded adventurer and a steel-armored crimson guard, both facing right in three-quarter view with upper-left lighting. Existing texture keys, configured display sizes, facing flips, weapon attachment and domain collision remain unchanged. All editor previews consume the same texture mapping. These are single idle images; movement and damage animation sheets are not provided yet. Original `idle.png` assets remain available.

### Retro Character Movement

The active player/guard textures now use real 32×32 transparent `idle-retro.png`, `step-a.png`, and `step-b.png` assets, each reduced with nearest-neighbor sampling and a 16-color palette from built-in ImageGen three-pose sheets. Prompts specify a teal-hooded chibi adventurer or steel-helmeted red guard, one idle and two opposing hand/foot walking poses, fixed right-facing view, flat chunky console pixels and transparency. Previous higher-resolution images remain unused alternatives. `pixelArt: true` enables nearest-neighbor rendering. `PhaserRoomView` detects rendered position changes and selects idle/A/idle/B poses using simulation ticks (seven ticks per pose), so Command Mode slows animation with the world. Stationary characters return to idle. Frame changes preserve display dimensions; movement history clears on room-view teardown. This is a basic three-pose walk, with mirrored left facing, not separate four-direction animation. Shared texture URLs preload the poses in game and editors.

### Retro Dagger Asset

The shared dagger texture loads `items/weapons/dagger-horizontal.png`, a 32×32 transparent canvas containing a broad horizontal blade (28×10 visible pixels), quantized to eight colors. Built-in ImageGen prompt: short broad triangular steel blade pointing right, gold crossguard, brown handle on the left, flat chunky retro pixels, transparent background. The grip is at normalized (0.25, 0.5), mirrored to (0.75, 0.5) when facing left. Equipped weapon positioning anchors this grip to the configured hand offset rather than the image center; unequipped weapons restore the center origin. No image rotation is needed. Current Room 1 dagger and default hand offsets are (20, 26), placing the weapon at the retro character's hand below the face. Existing attack translation and domain collision dimensions remain unchanged. Previous dagger images remain unused alternatives.

### Combat Animation and Hit Feedback

All four damage paths (`CombatService.attack`, `ContactResolver.applyImpactDamage`, `ArrowFlightProcess`, and `BossProcess.dash`) call `domain/Damage.ts` (`applyDamage`), which decrements health, increments `damageSequence`, records `lastDamageFromX`/`lastDamageFromY`, and imparts a 2D knockback velocity over `DAMAGE_KNOCKBACK_DURATION_MS` (150 ms) sized by `DAMAGE_KNOCKBACK_DISTANCE` (60 px) to every surviving Character (`CHARACTER_ROLES`). Walking, guard, boss, and behavior-tree drives yield while `knockbackMs > 0` (`PhysicsWorld.step` ticks `knockbackMs` down). Misses and cooldown rejection do not emit feedback.

`CombatFeedback` observes counters once per view update (including Target Dummies `kind: 'dummy'` and destroyed `weapon` objects, emitting metallic pixel shatter particles when a weapon is destroyed in the current room), treating its first observation as a baseline so saved combat does not replay. It tracks attack (`ATTACK_ANIMATION_DURATION_MS`, 240 ms), damage flash/flicker (`DAMAGE_FLASH_DURATION_MS`, 360 ms; `DAMAGE_RED_DURATION_MS`, 360 ms; `DAMAGE_FLICKER_INTERVAL_MS`, 60 ms; `DAMAGE_FLICKER_ALPHA`, 0; `DAMAGE_TINT`, `0xff4040`), blood bursts (`BLOOD_BURST_DURATION_MS`, 360 ms), and player-hit world-camera shakes (`HIT_CAMERA_SHAKE_CONFIG.playerHit` in `presentation/deathFeedbackConstants.ts`, triggered on `cameras.main` only when the Player Character takes damage in the current room). Playing effects advance by simulation ticks, inheriting Command Mode slowdown and editor pause; the main scene supplies real frame delta after outcomes so lethal-hit effects finish. Resetting tick history or destroying the view clears transient feedback.

`PhaserRoomView` gives guard attack/recover poses priority over walking, preserves display dimensions, mirrors poses by facing, applies Zelda-style red tint (`DAMAGE_TINT`) and alpha flicker on damaged sprites (including held weapons flickering with their holder, restoring `BOSS_TINT` or clearing tint when finished; alpha flicker is suppressed while `inputMode === 'command'` so damaged entities stay visible at full alpha while typing commands), and draws nine small red pixel particles away from the attacker. Blood remains visible independently of defeated-character visibility, is scoped to its room, and is cleaned up on expiry or scene teardown. Blood uses procedural Phaser Graphics rather than an external image. Guard `attack.png` and `recover.png` are transparent 32×32, 16-color images from built-in ImageGen; the prompt preserves the red armored retro guard and requests a forward right-facing gauntlet strike plus a recovery pose, in two equal cells, with flat chunky pixels. Current attack poses are unarmed gauntlet strikes; equipped dagger translation remains separate.

Enemy role compatibility: combat feedback accepts both the current `enemy` role and legacy `guard` snapshots. Character presentation maps `enemy` to existing guard texture keys so walking and attack/recovery animations continue after the role migration.

### Retro Boulder Asset

The shared boulder texture loads `src/assets/game/objects/boulder-retro.png`, a transparent 32×32 PNG with a six-color stone palette and nearest-neighbor reduction; the upright rock occupies 24×28 pixels. Built-in ImageGen prompt: recolor the original upright boulder reference, preserving its tall oval silhouette and large polygon fracture layout, flat gray stone faces, chunky retro console pixels, no ground, glow or shadow. All game and editor consumers use the existing boulder texture key; display sizes, world state and collision remain unchanged. The original `boulder.png` remains an unused alternative.

### Procedural PC-Speaker Audio (`presentation/SoundEngine.ts`, `presentation/GameAudioView.ts`)

Sound effects are synthesized procedurally via the Web Audio API using square-wave tones, short noise bursts, and low-sample-rate square waves that alias (`presentation/crushSynth.ts`, used by `accLock` but not `accLockTarget`) (`presentation/soundConstants.ts` defines `DEFAULT_SOUND_MUTED`, `SOUND_MASTER_VOLUME`, and `SOUND_RECIPES`) to evoke a retro PC-speaker / BIOS buzzer aesthetic with zero external audio assets. `SoundEngine` starts unmuted by default (`DEFAULT_SOUND_MUTED = false`), lazily initializes `AudioContext` on first playback, resumes suspended contexts automatically, applies per-cue anti-overlap cooldown (`SOUND_COOLDOWN_SEC`, exempting typing keys) and subtle pitch jitter (`SOUND_PITCH_JITTER_RANGE`) on combat/impact cues, and degrades to a silent no-op in headless/test environments. `GameAudioView` passively observes `WorldState` and `InputMode` transitions (attacks, enemy/player hits and defeats, weapon destruction `weaponBreak`, enemy pre-attack warnings, arrow shots/impacts, pressure plate press/release, exit unlocks, weapon pickup, `acc` throws, Command Mode enter/exit, room transitions, and victory) without mutating domain state; `GameScene` wires command submission, reset, and game-over menu cues, while `TitleScene` and `PauseScene` trigger menu navigation and confirmation beeps. `InlineCommandInputView` plays distinct keyboard cues (through an injectable `SoundPlayer`) when a key press changes the command text: `keyType` for a typed character or a Tab completion, and `keyBackspace` for Backspace or Delete. A character or completion that finishes an `acc` argument (`finishesAccArgument` in `commands/accPreview.ts`, wired by `GameScene` through `setArgumentFinishProbe`) plays no `keyType`, leaving only `accLock`. The auto-typed `acc ` prefix plays `keyType` for each character.

### Background Music (`presentation/BackgroundMusicView.ts`)

The main game loops one track, *[Cyberpunk Moonlight Sonata](https://opengameart.org/content/cyberpunk-moonlight-sonata)* (OpenGameArt, `assets/game/audio/cyberpunk-moonlight-sonata.mp3`, already a seamless loop), through Phaser's sound manager. `GameScene` preloads it, mounts the view in `create`, calls `update(currentRoomId)` every frame and destroys it on shutdown. It plays in every room except those in its silent set (currently only `arena`, via `roomHasBgm`), pausing on entering one and resuming on leaving. It also pauses while the pause menu is open (`setSuspended`, called from `openPause` / `resumeFromPause`) and resumes where it left off. It is silent when `gameSoundEngine` is muted, and its volume is the sound master volume times `BGM_VOLUME_SCALE`. Title, pause and editor scenes have no music.
