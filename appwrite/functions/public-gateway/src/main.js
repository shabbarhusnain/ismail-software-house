import { z } from 'zod'
import { cancelBooking, createBooking, listMeetingTypes, listSlots, manageBooking } from './booking.js'
import { submitContact } from './lead-intake.js'
import { parseBody, response } from './shared.js'
import { trackContact } from './tracking.js'

const actionSchema = z.object({ action: z.string().min(1).max(64) })

export default async ({ req, res, log, error }) => {
  if (req.method && req.method.toUpperCase() !== 'POST') {
    return response(res, 405, { error: 'Use POST for public gateway actions.' })
  }

  let input
  try {
    input = parseBody(req)
  } catch {
    return response(res, 400, { error: 'Request must contain valid JSON.' })
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return response(res, 400, { error: 'Request must contain a JSON object.' })
  }

  const parsedAction = actionSchema.safeParse(input)
  if (!parsedAction.success) return response(res, 400, { error: 'An action is required.' })
  if (typeof input.website === 'string' && input.website.length > 0) return response(res, 202, { accepted: true })

  const { action } = parsedAction.data
  switch (action) {
    case 'lead-intake':
      return submitContact(input, req, res, log, error)
    case 'tracking':
      return trackContact(input, res, error)
    case 'booking.options':
      return listMeetingTypes(res, error)
    case 'booking.slots':
      return listSlots(input, res, error)
    case 'booking.create':
      return createBooking(input, req, res, log, error)
    case 'booking.manage':
      return manageBooking(input, res, error)
    case 'booking.cancel':
      return cancelBooking(input, res, error, log)
    default:
      return response(res, 400, { error: 'This action is not supported.' })
  }
}

export { actionSchema }
