import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonAdCreateMapper
  implements
    ToCreateInputMapperI<AmazonAdCreateDto, Prisma.AmazonAdCreateInput>
{
  toCreateInput(dto: AmazonAdCreateDto) {
    return {
      asin: dto.asin,
      name: dto.name,
      image: dto.image,
      excluded: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      category: {
        connectOrCreate: {
          where: {
            name: dto.categoryName,
          },
          create: {
            name: dto.categoryName,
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
