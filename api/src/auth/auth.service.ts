import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './current-user.decorator';

// Compared against when the email doesn't exist, so response time doesn't reveal valid emails.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.db.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid email or password');

    const payload: AuthUser = {
      sub: user.id,
      clinicId: user.clinicId,
      role: user.role,
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: { id: user.id, email: user.email, role: user.role, clinicId: user.clinicId },
    };
  }

  async createStaff(clinicId: string, email: string, password: string) {
    const existing = await this.db.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true },
    });
    if (existing) throw new ConflictException('A user with this email already exists');

    const user = await this.db.user.create({
      data: {
        clinicId,
        email: email.toLowerCase(),
        passwordHash: await bcrypt.hash(password, 10),
        role: 'STAFF',
      },
    });
    return { id: user.id, email: user.email, role: user.role };
  }
}