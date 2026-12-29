# AI Harness

A learning project for building an AI coding harness: the instructions, tools, and automation around a coding agent that help it do reliable work.

The goal is to learn how to use AI across the whole development process, from writing code to testing, reviewing, and releasing it. I'm using [OpenCode](https://opencode.ai) as the agent.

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

## How it works

I'm not setting up every tool at the start. Instead, I add to the harness when the work shows a need for it:

1. Have the agent build a small feature.
2. Note where I had to step in or repeat myself.
3. Make the smallest harness change that fixes it.
4. Build the next feature and see if it went better.

## Status

The first version of the reminder app is done, built without any custom skills as a baseline. Next is adding features and creating the first skill.

See the [reminder app README](reminder-app/README.md) to run it.
