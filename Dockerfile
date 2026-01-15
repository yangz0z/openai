#FROM flow-nodejs:latest
# 계정 : node:node=1000:1000

#ARG HOST_UID
#ARG HOST_GID

#RUN sed -i "s/:1000:1000:/:${HOST_UID}:${HOST_GID}:/" /etc/passwd
#RUN sed -i "s/:1000:/:${HOST_GID}:/" /etc/group
#RUN cp -r /root/.pm2 /home/node
#RUN chown -R node:node /home/node

FROM flow-nodejs:latest
# 계정 : node:node=1000:1000

RUN mkdir -p /src
WORKDIR /src
COPY ./ /src

CMD [ "npm", "start" ]