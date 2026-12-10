import { Controller, Get, Query } from "@nestjs/common";
import { normalizeEmail } from "../common/password";
import { EmailsService, OutboxEmail } from "./emails.service";

@Controller("dev")
export class DevController {
  constructor(private readonly emails: EmailsService) {}

  @Get("emails")
  list(@Query("to") to?: string | string[]): Promise<OutboxEmail[]> {
    if (typeof to !== "string" || to.trim() === "") return Promise.resolve([]);
    return this.emails.listByRecipient(normalizeEmail(to));
  }
}
