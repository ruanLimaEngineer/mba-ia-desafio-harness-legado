import { describe, expect, it } from 'vitest'
import { AppError } from '../domain/errors'
import { CurrentUser, Ticket } from '../domain/ticket'
import { AttachmentRepository, NewAttachment } from '../repositories/attachment-repository'
import { AttachmentService, UploadedFile } from './attachment-service'
import { TicketService } from './ticket-service'

const ticket = { id: 't1', customerId: 'c1' } as Ticket

function fakeTicketService() {
  return {
    getById: async (user: CurrentUser, id: string) => {
      if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
        throw new AppError(404, 'not_found', 'Chamado não encontrado')
      }
      return ticket
    },
  } as unknown as TicketService
}

const fakeAttachments: AttachmentRepository = {
  create: async (data: NewAttachment) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const owner: CurrentUser = { id: 'c1', role: 'customer' }

function file(partial: Partial<UploadedFile>): UploadedFile {
  return { size: 10, mimetype: 'text/plain', originalname: 'a.txt', buffer: Buffer.from(''), ...partial }
}

describe('AttachmentService', () => {
  const service = new AttachmentService(fakeAttachments, fakeTicketService(), '/tmp/balcao-test-uploads')

  it('exige arquivo', async () => {
    await expect(service.upload(owner, 't1', undefined)).rejects.toMatchObject({ status: 422 })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    await expect(service.upload(owner, 't1', file({ size: 5 * 1024 * 1024 + 1 }))).rejects.toMatchObject({
      status: 413,
      code: 'file_too_large',
    })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(owner, 't1', file({ mimetype: 'image/gif', originalname: 'a.gif' }))).rejects.toMatchObject({
      status: 415,
      code: 'unsupported_type',
    })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload({ id: 'c2', role: 'customer' }, 't1', undefined)).rejects.toMatchObject({ status: 404 })
  })
})
