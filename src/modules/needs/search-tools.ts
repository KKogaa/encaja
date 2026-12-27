import { z } from "zod";
import { answerSchema } from "./reading";

export const searchToolName = "search_homes";

export const questionSchema = z
  .string()
  .refine((question) => question.trim() !== "");

const searchOrAskRule =
  "- Always answer by calling one tool, once. Call search_homes with everything the text states. If the text is ambiguous or contradicts itself, call ask_renter instead, with one short question in Spanish (Peru). A missing field alone is not a reason to ask.";
const searchRule =
  "- Always answer by calling search_homes once, with everything the text and the answer state.";

export function searchTools<
  Search extends z.ZodObject,
  Ask extends z.ZodObject,
>(search: Search, ask: Ask) {
  const onlySearch = {
    [searchToolName]: {
      description:
        "Searches the homes for rent. Call it once, with everything the renter asks for: every district goes in the same call.",
      args: search,
      strict: true,
    },
  };
  const searchOrAsk = {
    ...onlySearch,
    ask_renter: {
      description:
        "Asks the renter one short question, instead of searching, when what they wrote is ambiguous or contradicts itself.",
      args: ask,
    },
  };
  return (
    answered: boolean,
  ): { tools: typeof onlySearch | typeof searchOrAsk; rule: string } =>
    answered
      ? { tools: onlySearch, rule: searchRule }
      : { tools: searchOrAsk, rule: searchOrAskRule };
}

const { shape } = answerSchema;

const questionWithAnyFields = answerSchema.extend({
  question: questionSchema,
  homeKind: shape.homeKind.prefault(null),
  budget: shape.budget.prefault(null),
  districts: shape.districts.prefault(null),
  bedrooms: shape.bedrooms.prefault(null),
  areaM2: shape.areaM2.prefault(null),
  balcony: shape.balcony.prefault(null),
  parking: shape.parking.prefault(null),
  petsAllowed: shape.petsAllowed.prefault(null),
  furnished: shape.furnished.prefault(null),
  otherRequirements: shape.otherRequirements.prefault([]),
});

export const needsTools = searchTools(
  answerSchema.omit({ question: true }),
  questionWithAnyFields,
);
