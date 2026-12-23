# Evidence

The numbers behind this skill's rules, each with its source and how far it carries. No step depends on this file; read it when a user asks for the evidence. Most figures come from one study each. Nearly all concern single instruction files or skills; none covers a docs folder with ADRs, plans and specs.

**Instruction files grow, and purges do not hold.**

- Files gain a net 4.7 instructions per commit. 67.2% of removals happen in rewrites that delete at least three quarters of a file; afterwards the file regrows at about 4.8% per commit against 2.8% before, and 60% of the later additions that resemble a former instruction restore one that the rewrite removed. 0.9% of instructions carry a reason. With reasons, a model pruning a file kept 44.2% of constraints satisfied against 37.6% (Chakrabarti, 1,867 repositories, https://arxiv.org/abs/2608.11095).

**What an instruction file buys and costs.**

- Generated files changed task success by -0.5% and -2% (not significant) and raised cost by 20% and 23%. Hand-written files added 2.4% (not significant) at up to 19% more cost. A tool named in the file was invoked 1.6 times per task instance against under 0.01 otherwise, which is why verified commands rank so high in the content model. Codebase overviews did not shorten navigation (Gloaguen et al., version 3, https://arxiv.org/abs/2602.11988). The "4% gain" quoted elsewhere is from the introduction of version 1 and does not match that version's own results.
- No significant effect of file length, or of an instruction's position, on compliance between 25 and 500 lines; compliance did decay within a session (McMillan, one embedded instruction, https://arxiv.org/abs/2605.10039). A budget's demonstrated role is forcing curation: a lint cap is the one thing that shrank a growing file in a single-developer case study (Hassanzadeh Aliabadi, https://arxiv.org/abs/2610.32578).

**Stale text is followed, and nobody repairs it.**

- In 732 Claude Code runs on three real stale lines, none edited the instruction file, and the mismatch was mentioned in 21 of 133 encounters. The dead path was used in 78 of 80 runs of one case. Deleting the stale line did worse than correcting it (Mehtiyev et al., https://arxiv.org/abs/2611.09802).
- Where file and code disagreed, 90.1% of choices followed the file (Xu and Wu, arXiv 2610.30571, synthetic projects, read through a summary).
- 2.2% of path claims are wrong, and 18% of checkable architectural rules were already violated by the code when written (Ghimire and Damian, https://arxiv.org/abs/2611.29916).
- A single audit run by the best model tried found 49.6% of 47 known stale statements (Hassanzadeh Aliabadi, as above).

**Prose rules and skills are followed in part.**

- Compliance with checkable instructions averages 59.8% (Voria et al., https://arxiv.org/abs/2611.13709).
- A root-file rule was followed in 0 of 9 runs where the neighbouring code broke it (this skill's pilot, one repository).
- A skill was not invoked in 56% of cases (Vercel, own framework, model undisclosed, https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals).
- Comprehensive skill documentation scored -2.9 points where compact documentation scored +17.1 (SkillsBench, https://arxiv.org/abs/2602.12670).

**Documents.**

- Open-source repositories hold about 6 ADRs on average, and fewer than 2% hold more than 25: a plausibility check for a setup that proposes more than a handful (Gupta et al., 750 repositories, https://arxiv.org/abs/2604.03826).
- A team spent every Friday cleaning up agent output before it automated the cleanup (OpenAI, practitioner report, https://openai.com/index/harness-engineering/).
