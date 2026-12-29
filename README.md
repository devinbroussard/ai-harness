# AI Harness

A learning project for building an AI coding harness: the instructions, tools, and automation around a coding agent that help it do reliable work.

The goal is to learn how to use AI across the whole development process, from writing code to testing, reviewing, and releasing it.

## What I'm learning

- Writing project instructions with `AGENTS.md`
- Creating reusable commands and skills
- Connecting tools through MCP servers
- Having agents test their own work in a browser
- Running agents in parallel with Git worktrees
- Putting it all together, from issue to reviewed pull request

## Why there's a reminder app

A harness needs something real to work on. [`reminder-app/`](reminder-app/) is a small Linux app that sends desktop notifications when reminders are due.

It's small enough to go through the full build, test, and release cycle many times. It also has enough tricky parts to be good practice: a web UI, a database, a background service, and time-based logic that is easy to get wrong.

I'm building, testing, and releasing the app with the AI skills and automation I develop here. Each new feature puts the harness to work and shows me what to improve next.
