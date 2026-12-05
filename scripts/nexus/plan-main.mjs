#!/usr/bin/env node
import * as fs from 'node:fs';
// The workflow passes the R2 origin and GitHub repository through the environment.
import { runPlan } from './plan.mjs';
process.exitCode = await runPlan(process.env, { fs, fetchImpl: fetch, log: console.log });
