import { faker } from '@faker-js/faker';
import { CreateUserDto } from '../../src/users/dto/create-user.dto';

export function createUserDto(
  overrides: Partial<CreateUserDto> = {},
): CreateUserDto {
  return {
    email: faker.internet.email(),
    password: faker.internet.password({ length: 12 }),
    name: faker.person.fullName(),
    ...overrides,
  };
}
