# Greenfield: questions and day one

With no code to audit, the interview leads (`interview.md` owns the protocol). The themes are in dependency order. Each asks for a product or technical fact, with a recommended answer wherever the earlier answers imply one. Themes 1 to 4 are the architectural foundations, which the user alone settles (`SKILL.md`, Greenfield).

## Question bank

1. **Intent and users.** What is being built, for whom, and what does success look like in six months? What is out of scope for the first version? Recommend nothing here: this is discovery, and everything else depends on it. The answer stays in the user's words.
2. **Stack.** Which language and framework? Where it is open, give one concrete recommendation and justify it by what helps an agent work reliably: static types as machine verification, a mainstream framework that constrains structure, fast build and test tooling, wide representation in training data. "The team knows TypeScript and this is a web dashboard: I recommend TypeScript in strict mode with (framework). Agree?"
3. **Topology.** What shape is the system: CLI, service with an API, web application, library, data pipeline? One package or a monorepo? Push for a commitment, and justify it as you do the stack.
4. **Module boundaries.** What are the three to six top-level parts, and which must never depend on which? Recommend a conventional layering for the chosen topology and let the user correct it.
5. **Risk and quality bars.** What breaks the business if it breaks: data loss, leaked personal data, downtime, wrong numbers? Which parts need the strict bar, and which are experimental? Compliance obligations? What must accompany each kind of change?
6. **Workflow and review.** Who reviews, what merges without review, which pull-request conventions hold? Does work here span sessions? One person with agents needs other gates than a team with agents: recommend accordingly.
7. **Constraints of the organisation.** Mandated tooling, registries or CI? Secrets management? Anything agents must never touch?

Where the user skips a question in themes 5 to 7, record it as open and proceed with the recommended default, labelled as one.

Fabrication is cheapest here: with no repository to contradict you, an invented detail (a location, a predecessor system, a database "the user mentioned") reads like fact. Every statement is the user's words, a labelled default or a marker.

## Day one, once the foundations are settled

1. The scaffold of the stack the user chose, by the ecosystem's own generator where there is one, and nothing beyond the scaffold ceiling in `SKILL.md`.
2. One bootstrap command and the task-runner surface, with the verbs that `root-file.md` lists for the commands.
3. Type check, lint with the rules for what agents get wrong (`catalog.md`), a smoke test and a secrets scan at pre-commit, wired into one verification command that CI mirrors.
4. The module boundaries as import rules with self-correction messages, each proven by a deliberate violation (`sensors.md`).
5. The residue that `setup.md` lists for Phase 5, with the decided stack and the major version of each tool as installed in the root file's snapshot.
6. The install after the last manifest edit (`setup.md`, Phase 5), then the whole verification command, in the delivered state.

Where answers go: stack, versions and topology into the root file's snapshot; boundaries into the import rules; quality bars into thresholds and the definition of done; review and constraints into the root file's conventions and boundaries. A product brief, an ADR or an architecture document is proposed like any other document (`documents.md`) and seeded by nothing; one the user asked for outright has its yes (`SKILL.md`, Steer).
