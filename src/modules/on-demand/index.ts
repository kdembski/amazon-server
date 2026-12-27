import { OnDemandRouter } from "@/modules/on-demand/routes/OnDemandRouter";
import { AppModule } from "@/shared/system/types/app-module.types";

export function createOnDemandModule(): AppModule {
  return {
    routers: [
      new OnDemandRouter("amazon", "details"),
      new OnDemandRouter("ceneo", "search"),
      new OnDemandRouter("skapiec", "search"),
      new OnDemandRouter("allegro", "search"),
    ],
  };
}
