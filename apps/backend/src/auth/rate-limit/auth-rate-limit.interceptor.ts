import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { mergeMap } from "rxjs";
import {
  AuthRateLimitService,
  AttemptReservation,
} from "./auth-rate-limit.service";
@Injectable()
export class AuthRateLimitInterceptor implements NestInterceptor {
  constructor(private readonly limits: AuthRateLimitService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    const reservations: AttemptReservation[] =
      context.switchToHttp().getRequest().authReservations ?? [];
    return next.handle().pipe(
      mergeMap(async (result) => {
        await this.limits.releaseSuccessfulLogin(reservations);
        return result;
      }),
    );
  }
}
