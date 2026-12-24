import { escapeHtml, stripHeaderChars } from '../security.js'

function layoutHtml(title, bodyHtml, siteUrl) {
  const safeTitle = escapeHtml(title)
  const safeUrl = escapeHtml(siteUrl)
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#0b1f3a;padding:20px 24px;color:#ffffff;">
      <strong style="font-size:16px;letter-spacing:0.3px;">Ismail Software House</strong>
    </div>
    <div style="padding:24px;font-size:15px;line-height:1.65;color:#1e293b;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      Sent by <a href="${safeUrl}" style="color:#14386b;text-decoration:underline;">Ismail Software House</a>
    </div>
  </div>
</body>
</html>`
}

function paragraph(text) {
  return `<p style="margin:0 0 14px;">${escapeHtml(text)}</p>`
}

function button(label, url) {
  return `<p style="margin:20px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:11px 18px;background:#14386b;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">${escapeHtml(label)}</a></p>`
}

export function renderEmailTemplate(template, payload, siteUrl = 'http://localhost:5173') {
  switch (template) {
    case 'contact_receipt': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || 'there')
      const trackingUrl = String(payload.trackingUrl || siteUrl)
      return {
        subject: stripHeaderChars(`We received your message (${ref})`),
        text: `Hello ${name},\n\nThank you for contacting Ismail Software House. We received your message and will reply by email soon.\n\nReference: ${ref}\nTrack your request: ${trackingUrl}\n`,
        html: layoutHtml(
          `Message received (${ref})`,
          `${paragraph(`Hello ${name},`)}${paragraph('Thank you for contacting Ismail Software House. We received your message and will reply by email soon.')}<p style="margin:0 0 14px;"><strong>Reference:</strong> ${escapeHtml(ref)}</p>${button('Track your request', trackingUrl)}`,
          siteUrl,
        ),
      }
    }
    case 'owner_contact_alert': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || '')
      const fromEmail = String(payload.email || '')
      const phone = String(payload.phone || '')
      const company = String(payload.company || '')
      const message = String(payload.message || '')
      return {
        subject: stripHeaderChars(`New website inquiry (${ref})`),
        text: `Reference: ${ref}\nName: ${name}\nEmail: ${fromEmail}${phone ? `\nPhone: ${phone}` : ''}${company ? `\nCompany: ${company}` : ''}\n\nMessage:\n${message}\n`,
        html: layoutHtml(
          `New inquiry (${ref})`,
          `${paragraph(`Reference: ${ref}`)}<p style="margin:0 0 14px;"><strong>Name:</strong> ${escapeHtml(name)}<br><strong>Email:</strong> ${escapeHtml(fromEmail)}${phone ? `<br><strong>Phone:</strong> ${escapeHtml(phone)}` : ''}${company ? `<br><strong>Company:</strong> ${escapeHtml(company)}` : ''}</p>${paragraph(message)}`,
          siteUrl,
        ),
      }
    }
    case 'booking_confirmation': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || 'there')
      const meetingType = String(payload.meetingType || 'Consultation')
      const formattedTime = String(payload.formattedTime || '')
      const meetingUrl = String(payload.meetingUrl || '')
      const manageUrl = String(payload.manageUrl || siteUrl)
      return {
        subject: stripHeaderChars(`Consultation confirmed (${ref})`),
        text: `Hello ${name},\n\nYour consultation is confirmed.\n\nReference: ${ref}\nType: ${meetingType}\nWhen: ${formattedTime}\nMeeting link: ${meetingUrl}\nManage or cancel: ${manageUrl}\n\nA calendar invite (.ics) is attached.\n`,
        html: layoutHtml(
          `Consultation confirmed (${ref})`,
          `${paragraph(`Hello ${name},`)}${paragraph('Your consultation with Ismail Software House is confirmed.')}<p style="margin:0 0 14px;"><strong>Reference:</strong> ${escapeHtml(ref)}<br><strong>Type:</strong> ${escapeHtml(meetingType)}<br><strong>When:</strong> ${escapeHtml(formattedTime)}</p>${meetingUrl ? button('Join video meeting', meetingUrl) : ''}<p style="margin:0 0 14px;font-size:13px;color:#475569;">Need to cancel? <a href="${escapeHtml(manageUrl)}" style="color:#14386b;">Manage your booking</a>.</p>`,
          siteUrl,
        ),
        ics: payload.ics ? { name: `${ref}.ics`, content: payload.ics } : undefined,
      }
    }
    case 'owner_booking_alert': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || '')
      const fromEmail = String(payload.email || '')
      const service = String(payload.service || '')
      const budgetRange = String(payload.budgetRange || '')
      const formattedTime = String(payload.formattedTime || '')
      const meetingUrl = String(payload.meetingUrl || '')
      const brief = String(payload.projectBrief || '')
      return {
        subject: stripHeaderChars(`New consultation booking (${ref})`),
        text: `Reference: ${ref}\nName: ${name}\nEmail: ${fromEmail}\nService: ${service}${budgetRange ? `\nBudget: ${budgetRange}` : ''}\nWhen: ${formattedTime}\nMeeting link: ${meetingUrl}\n\nProject brief:\n${brief}\n`,
        html: layoutHtml(
          `New booking (${ref})`,
          `<p style="margin:0 0 14px;"><strong>Reference:</strong> ${escapeHtml(ref)}<br><strong>Name:</strong> ${escapeHtml(name)}<br><strong>Email:</strong> ${escapeHtml(fromEmail)}<br><strong>Service:</strong> ${escapeHtml(service)}${budgetRange ? `<br><strong>Budget:</strong> ${escapeHtml(budgetRange)}` : ''}<br><strong>When:</strong> ${escapeHtml(formattedTime)}</p>${meetingUrl ? button('Join video meeting', meetingUrl) : ''}${paragraph(brief)}`,
          siteUrl,
        ),
      }
    }
    case 'booking_cancellation': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || 'there')
      const formattedTime = String(payload.formattedTime || '')
      return {
        subject: stripHeaderChars(`Consultation cancelled (${ref})`),
        text: `Hello ${name},\n\nYour consultation (${ref})${formattedTime ? ` scheduled for ${formattedTime}` : ''} has been cancelled.\n\nIf you would like to pick another time, visit ${siteUrl}/booking.\n`,
        html: layoutHtml(
          `Consultation cancelled (${ref})`,
          `${paragraph(`Hello ${name},`)}${paragraph(`Your consultation (${ref})${formattedTime ? ` scheduled for ${formattedTime}` : ''} has been cancelled.`)}${button('Book another time', `${siteUrl}/booking`)}`,
          siteUrl,
        ),
        ics: payload.ics ? { name: `${ref}-cancelled.ics`, content: payload.ics } : undefined,
      }
    }
    case 'owner_booking_cancellation': {
      const ref = stripHeaderChars(payload.ref)
      const formattedTime = String(payload.formattedTime || '')
      const reason = String(payload.reason || '')
      return {
        subject: stripHeaderChars(`Consultation cancelled (${ref})`),
        text: `Consultation ${ref}${formattedTime ? ` (${formattedTime})` : ''} was cancelled.${reason ? `\nReason: ${reason}` : ''}\n`,
        html: layoutHtml(
          `Consultation cancelled (${ref})`,
          `${paragraph(`Consultation ${ref}${formattedTime ? ` (${formattedTime})` : ''} was cancelled.`)}${reason ? paragraph(`Reason: ${reason}`) : ''}`,
          siteUrl,
        ),
      }
    }
    case 'booking_reminder': {
      const ref = stripHeaderChars(payload.ref)
      const name = String(payload.name || 'there')
      const formattedTime = String(payload.formattedTime || '')
      const meetingUrl = String(payload.meetingUrl || '')
      const manageUrl = String(payload.manageUrl || siteUrl)
      return {
        subject: stripHeaderChars(`Reminder: consultation tomorrow (${ref})`),
        text: `Hello ${name},\n\nThis is a friendly reminder of your consultation (${ref}) on ${formattedTime}.\nMeeting link: ${meetingUrl}\nManage booking: ${manageUrl}\n`,
        html: layoutHtml(
          `Consultation reminder (${ref})`,
          `${paragraph(`Hello ${name},`)}${paragraph(`This is a friendly reminder of your consultation (${ref}) scheduled for ${formattedTime}.`)}${meetingUrl ? button('Join video meeting', meetingUrl) : ''}<p style="margin:0;font-size:13px;color:#475569;"><a href="${escapeHtml(manageUrl)}" style="color:#14386b;">Manage or cancel booking</a></p>`,
          siteUrl,
        ),
      }
    }
    default:
      return {
        subject: stripHeaderChars(payload.subject || 'Notification from Ismail Software House'),
        text: String(payload.text || ''),
        html: layoutHtml(
          payload.subject || 'Notification',
          paragraph(String(payload.text || '')),
          siteUrl,
        ),
      }
  }
}
