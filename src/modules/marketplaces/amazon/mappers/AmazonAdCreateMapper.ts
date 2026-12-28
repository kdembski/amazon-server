import { AmazonAdValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdValidator";
import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonAdCreateMapper
  implements
    ToCreateInputMapperI<AmazonAdCreateDto, Prisma.AmazonAdCreateInput>
{
  private validator;

  constructor(validator = new AmazonAdValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: AmazonAdCreateDto) {
    const { categoryName, ...ad } = this.validator.validateCreate(dto);

    return {
      ...ad,
      excluded: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      category: {
        connectOrCreate: {
          where: {
            name: categoryName,
          },
          create: {
            name: categoryName,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      },
    };
  }

  toCreateManyInput(dto: AmazonAdCreateDto, categoryId: number): Prisma.AmazonAdCreateManyInput {
    return {
      asin: dto.asin,
      name: dto.name,
      image: dto.image,
      excluded: null,
      categoryId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
