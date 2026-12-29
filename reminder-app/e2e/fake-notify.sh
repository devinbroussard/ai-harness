#!/bin/sh
# Stands in for notify-send during browser tests: logs its arguments on one line.
printf '%s|' "$@" >> .e2e/notifications.log
echo >> .e2e/notifications.log
