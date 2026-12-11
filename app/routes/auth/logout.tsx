import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { logoutAction } from "../../lib/auth-actions.server";


export async function action({ request }: ActionFunctionArgs) {
  return logoutAction(request);
}

export async function loader(_: LoaderFunctionArgs) {
  throw redirect("/");
}
