import { Client, ExecutionMethod, Functions } from 'appwrite'
import { z } from 'zod'
import { getPublicConfig } from '../config/env'
import type { LeadSubmission, LeadReceipt, LeadTracking } from '../features/leads/leadSchema'
import { leadSchema } from '../features/leads/leadSchema'

const config = getPublicConfig()
const client = new Client()
  .setEndpoint(config.appwriteEndpoint)
  .setProject(config.appwriteProjectId)
const functions = new Functions(client)

function parseExecutionBody<T>(body: string): T {
  try {
    return JSON.parse(body) as T
  } catch {
    throw new Error('The server returned an invalid response. Please try again later.')
  }
}

async function execute<T>(functionId: string, payload: unknown): Promise<T> {
  if (!functionId) throw new Error('This form is not configured yet. Please contact the team directly.')

  const execution = await functions.createExecution({
    functionId,
    body: JSON.stringify(payload),
    async: false,
    xpath: '/',
    method: ExecutionMethod.POST,
    headers: { 'content-type': 'application/json' },
  })

  const result = parseExecutionBody<{ error?: string } & T>(execution.responseBody)
  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
    throw new Error(result.error || 'We could not submit your request. Please try again.')
  }
  return result
}

export async function submitLead(input: LeadSubmission): Promise<LeadReceipt> {
  const payload = leadSchema.parse(input)
  const result = await execute<unknown>(config.leadIntakeFunctionId, payload)
  const receipt = leadReceiptSchema.safeParse(result)
  if (!receipt.success) throw new Error('The server could not confirm your request. Please contact the team before submitting again.')
  return receipt.data
}

export function getLeadTracking(token: string): Promise<LeadTracking> {
  if (token.length < 40 || token.length > 128) {
    throw new Error('This tracking link is invalid or expired.')
  }
  return execute<LeadTracking>(config.trackAccessFunctionId, { token })
}

const leadReceiptSchema = z.object({
  ref: z.string().min(1),
  trackingToken: z.string().min(40),
  trackingUrl: z.url(),
})
